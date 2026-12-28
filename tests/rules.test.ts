import { describe, expect, it } from 'vitest'
import { DECK } from '../src/engine/cards'
import { MAIN } from '../src/engine/constants'
import { applyAction, attackArea, cheat, isLegal, legalActions, mounts, targets, viewFor } from '../src/engine/rules'
import { chooseAction } from '../src/ai/ai'
import { targetRect } from '../src/engine/board'
import { newGame } from '../src/engine/setup'
import type { Action, GameState } from '../src/engine/types'
import { blank, scrapper } from './helpers'

const run = (s: GameState, ...as: Action[]) => as.reduce(applyAction, s)
const pass: Action = { type: 'pass' }

describe('standard actions', () => {
  it('deploys, moves, digs, chooses, then hands over the turn', () => {
    const s = blank()
    const top = s.heaps[2].cards.slice(0, 4)
    const unit = { kind: 'worker', id: 0 } as const, to = { x: 2, y: 9 }
    // Deploying and moving on are two separate actions.
    expect(() => run(s, { type: 'move', unit, to })).toThrow('Illegal action')
    let g = run(s, { type: 'move', unit, to: { x: 3, y: 11 } })
    expect(g).toMatchObject({ current: 1, players: [{ energy: 19 }, {}] })
    g = run(g, pass, { type: 'move', unit, to }, pass)
    expect(g.players[0].energy).toBe(18)
    g = run(g, { type: 'dig', worker: 0, heap: 2 })
    expect(g).toMatchObject({ phase: 'dig', current: 0, pending: { cards: top.slice(0, 3) } })
    expect(legalActions(g).every(a => a.type === 'choose')).toBe(true)
    g = run(g, { type: 'choose', index: 1 })
    expect(g.players[0].hand).toEqual([top[1]])
    expect(g.heaps[2].cards[0]).toBe(top[3])
    expect(g.heaps[2].cards).toHaveLength(s.heaps[2].cards.length - 1)
    expect(new Set(g.heaps[2].cards.slice(-2))).toEqual(new Set([top[0], top[2]]))
    expect(g.current).toBe(1)
    expect(s.players[0].energy).toBe(20)
  })
  it('returns leftover cards in a random order', () => {
    const orders = new Set<boolean>()
    for (let rng = 1; rng <= 20; rng++) {
      const s = { ...blank(), rng }
      s.players[0].workers[0].pos = { x: 2, y: 9 }
      const [, a] = s.heaps[2].cards
      const g = run(s, { type: 'dig', worker: 0, heap: 2 }, { type: 'choose', index: 0 })
      orders.add(g.heaps[2].cards.at(-1) === a)
    }
    expect(orders.size).toBe(2)
  })
  it('stops digging at 8 cards until one is used or recycled', () => {
    const s = blank()
    s.players[0].workers[0].pos = { x: 2, y: 9 }
    s.players[0].hand = s.heaps[0].cards.splice(0, 8)
    const dig: Action = { type: 'dig', worker: 0, heap: 2 }
    expect(isLegal(s, dig)).toBe(false)
    expect(isLegal(run(s, { type: 'recycle', card: s.players[0].hand[0] }), dig)).toBe(true)
  })
  it('only digs in a touching heap', () => {
    const s = blank()
    s.players[0].workers[0].pos = { x: 2, y: 10 }
    expect(isLegal(s, { type: 'dig', worker: 0, heap: 2 })).toBe(false)
  })
  it('lets a worker dig in each heap once per round', () => {
    const s = blank()
    Object.assign(s.heaps[1], { x: 0, y: 6 })
    s.players[0].workers[0].pos = { x: 2, y: 7 }
    s.players[0].workers[1].pos = { x: 2, y: 6 }
    const dig = (worker: number, heap: number): Action => ({ type: 'dig', worker, heap })
    const keep: Action = { type: 'choose', index: 0 }
    const step = (y: number): Action => ({ type: 'move', unit: { kind: 'worker', id: 0 }, to: { x: 2, y } })
    let g = run(s, dig(0, 1), keep, pass)
    expect(isLegal(g, dig(0, 1))).toBe(false)
    expect(isLegal(g, dig(1, 1))).toBe(true)
    g = run(g, step(8), pass)
    expect(isLegal(g, dig(0, 2))).toBe(true)
    g = run(g, dig(0, 2), keep, pass, step(7), pass)
    expect(isLegal(g, dig(0, 1))).toBe(false)
    g = run(g, pass, pass)
    expect(g.round).toBe(2)
    expect(isLegal(g, dig(0, 1))).toBe(true)
  })
  it('lets a worker touching two heaps dig in both without moving', () => {
    const s = blank()
    Object.assign(s.heaps[1], { x: 3, y: 8 })
    s.players[0].workers[0].pos = { x: 2, y: 8 }
    const dig = (heap: number): Action => ({ type: 'dig', worker: 0, heap })
    const keep: Action = { type: 'choose', index: 0 }
    let g = run(s, dig(2), keep, pass)
    expect(isLegal(g, dig(2))).toBe(false)
    g = run(g, dig(1), keep, pass)
    expect(g.players[0]).toMatchObject({ energy: 18, workers: [{ dug: [2, 1] }, {}, {}] })
    expect(legalActions(g).some(a => a.type === 'dig')).toBe(false)
  })
  it('drops new heaps when the last card is dug up', () => {
    const s = blank()
    const last = s.heaps[2].cards[0]
    s.heaps.forEach((h, i) => { h.cards = i === 2 ? [last] : [] })
    s.players[0].workers[0].pos = { x: 2, y: 8 }
    s.players[1].scrappers = [scrapper(1, { x: 5, y: 5 })]
    s.players[1].hand = [DECK.find(c => c.id !== last)!.id]
    let g = run(s, { type: 'dig', worker: 0, heap: 2 })
    expect(g.drops).toBe(0)
    g = run(g, { type: 'choose', index: 0 })
    expect(g).toMatchObject({ drops: 1, current: 1 })
    // Every card comes back, starting hands included, except the ones being held.
    const back = g.heaps.flatMap(h => h.cards)
    expect(back).toHaveLength(98)
    expect([...back, ...g.players.flatMap(p => p.hand)].sort()).toEqual(DECK.map(c => c.id).sort())
    expect(g.heaps).toHaveLength(5)
    expect(g.players[0].workers[0].dug).toEqual([])
  })
  it('never drops a heap on a unit, and makes fewer, bigger heaps when space is short', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const s = { ...blank(), rng: seed }
      s.heaps.forEach(h => { h.cards = [] })
      // Scrappers across the middle leave room for only a few heaps.
      s.players[0].scrappers = [1, 2, 3, 4].map((bay, i) => scrapper(bay, { x: i * 3, y: 3 }))
      s.players[1].scrappers = [1, 2, 3, 4].map((bay, i) => scrapper(bay, { x: i * 3, y: 6 }))
      s.players[0].workers.forEach((w, i) => { w.pos = { x: 1 + i * 4, y: 9 } })
      s.players[0].hand = ['scrap-church-bell']
      const g = run(s, { type: 'recycle', card: 'scrap-church-bell' })
      expect(g.drops).toBe(1)
      expect(g.heaps.length).toBeGreaterThan(0)
      expect(g.heaps.length).toBeLessThan(5)
      expect(g.heaps.flatMap(h => h.cards)).toHaveLength(100)
      const units = g.players.flatMap(p => [...p.workers.map(w => ({ pos: w.pos, size: 1 })), ...p.scrappers.map(c => ({ pos: c.pos, size: 2 }))])
      for (const h of g.heaps) for (const { pos, size } of units) if (pos)
        expect(h.x + 2 <= pos.x || pos.x + size <= h.x || h.y + 2 <= pos.y || pos.y + size <= h.y).toBe(true)
    }
  })
  it('gives both sides the same when the player cheats, without using a turn', () => {
    const s = blank(), g = cheat(s)
    expect(g.players.map(p => [p.scrap, p.energy])).toEqual([[70, 30], [70, 30]])
    expect(g.current).toBe(s.current)
    expect(s.players[0].scrap).toBe(50)
    expect(legalActions(s).some(a => (a.type as string) === 'cheat')).toBe(false)
  })
  it('builds from hand or stock and pays both costs', () => {
    const s = blank()
    s.players[0].hand = ['torso-fridge-hull']
    const g = run(s, { type: 'build', torso: 'torso-fridge-hull', legs: 'stock-legs', bay: 2 })
    expect(g.players[0]).toMatchObject({ scrap: 42, hand: [], scrappers: [{ bay: 2, pos: null }] })
    expect(isLegal({ ...g, current: 0 }, { type: 'build', torso: 'stock-torso', legs: 'stock-legs', bay: 2 })).toBe(false)
    expect(isLegal(s, { type: 'build', torso: 'stock-torso', legs: 'stock-legs', bay: 3 })).toBe(false)
  })
  it('fills 4 generator slots, then needs an expansion', () => {
    const s = blank()
    const gen: Action = { type: 'generator', card: 'stock-generator', section: 'main' }
    const g = run(s, gen, pass, gen, pass, gen, pass)
    expect(g.players[0].scrap).toBe(41)
    expect(isLegal(g, gen)).toBe(false)
    const e = run(g, { type: 'expand', side: 'left' }, pass)
    expect(e.players[0].scrap).toBe(38)
    expect(isLegal(e, { ...gen, section: 'left' })).toBe(true)
    expect(isLegal(e, { type: 'expand', side: 'left' })).toBe(false)
    expect(isLegal(e, { type: 'build', torso: 'stock-torso', legs: 'stock-legs', bay: 3 })).toBe(true)
  })
  it('attaches one weapon per scrapper and two to the garage', () => {
    const s = blank()
    s.players[0].hand = ['weapon-nail-gun', 'weapon-arc-welder', 'weapon-harpoon-winch', 'weapon-buzzsaw-arm']
    s.players[0].scrappers = [scrapper(1, null)]
    const g = run(s,
      { type: 'attach', card: 'weapon-nail-gun', to: { kind: 'scrapper', bay: 1 } }, pass,
      { type: 'attach', card: 'weapon-arc-welder', to: { kind: 'section', id: 'main' } }, pass,
      { type: 'attach', card: 'weapon-harpoon-winch', to: { kind: 'section', id: 'main' } }, pass)
    expect(g.players[0].scrap).toBe(50 - 2 - 5 - 4)
    expect(legalActions(g).some(a => a.type === 'attach')).toBe(false)
  })
  it('recycles as a free action', () => {
    const s = blank()
    s.players[0].hand = ['scrap-church-bell']
    const g = run(s, { type: 'recycle', card: 'scrap-church-bell' })
    expect(g).toMatchObject({ current: 0, players: [{ scrap: 57, hand: [] }, {}] })
    expect(g.heaps).toEqual(s.heaps)
  })
  it('refuses unaffordable actions', () => {
    const s = blank()
    Object.assign(s.players[0], { scrap: 0, energy: 0 })
    expect(legalActions(s)).toEqual([pass])
    expect(() => run(s, { type: 'expand', side: 'left' })).toThrow(/Illegal/)
  })
})

describe('attacks', () => {
  const shot: Action = { type: 'attack', source: { kind: 'scrapper', bay: 1 }, melee: false, target: { kind: 'section', id: 'main' } }
  const melee: Action = { ...shot, melee: true }
  const ready = () => {
    const s = blank()
    s.players[0].scrappers = [scrapper(1, { x: 5, y: 0 }, 'weapon-shotgun-exhaust')]
    return s
  }
  it('rolls the dice, pays energy and fires once per round', () => {
    const g = run(ready(), shot)
    const dice = g.log.find(l => l.dice)!.dice!
    expect(dice).toHaveLength(4)
    expect(g.players[1].sections[0].damage).toBe(dice.reduce((a, b) => a + b))
    expect(g.players[0].energy).toBe(18)
    const mine = run(g, pass)
    expect(isLegal(mine, shot)).toBe(false)
    expect(isLegal(mine, melee)).toBe(false)
    expect(isLegal(run(mine, pass, pass, pass), shot)).toBe(true)
  })
  it('destroys at exactly equal damage, not one short', () => {
    const s = ready()
    s.players[1].sections[0].damage = MAIN.durability - 3
    const hurt = run(s, melee)
    expect(hurt.winner).toBeNull()
    s.players[1].sections[0].damage = MAIN.durability - 2
    const g = run(s, melee)
    expect(g).toMatchObject({ phase: 'over', winner: 0 })
    expect(legalActions(g)).toEqual([])
  })
  it('rolls every number on the kind of dice a weapon uses, and no others', () => {
    for (const [weapon, count, die] of [['weapon-buzzsaw-arm', 3, 4], ['weapon-chain-whip', 2, 6], ['weapon-bowling-ball-catapult', 2, 10], ['weapon-wrecking-ball', 2, 12]] as const) {
      const seen = new Set<number>()
      for (let rng = 1; rng <= 300; rng++) {
        const s = { ...blank(), rng: rng * 7919 }
        s.players[0].scrappers = [scrapper(1, { x: 5, y: weapon === 'weapon-bowling-ball-catapult' ? 3 : 0 }, weapon)]
        const entry = run(s, { type: 'attack', source: { kind: 'scrapper', bay: 1 }, melee: false, target: { kind: 'section', id: 'main' } }).log.find(l => l.dice)!
        expect(entry).toMatchObject({ die })
        expect(entry.dice).toHaveLength(count)
        entry.dice!.forEach(n => seen.add(n))
      }
      expect([...seen].sort((a, b) => a - b)).toEqual(Array.from({ length: die }, (_, i) => i + 1))
    }
  })
  it('sends a destroyed worker home', () => {
    const s = ready()
    s.players[1].workers[2].pos = { x: 7, y: 0 }
    const g = run(s, { ...melee, target: { kind: 'worker', id: 2 } } as Action)
    expect(g.players[1].workers[2].pos).toBeNull()
  })
  it('pays recycle value to the owner of a destroyed scrapper', () => {
    const s = ready()
    s.players[1].scrappers = [{ ...scrapper(2, { x: 7, y: 0 }, 'weapon-harpoon-winch'), damage: 6 }]
    const g = run(s, { ...melee, target: { kind: 'scrapper', bay: 2 } } as Action)
    expect(g.players[1].scrappers).toEqual([])
    expect(g.players[1].scrap).toBe(50 + 1 + 1 + 3)
  })
  it('destroys an expansion with its contents, sparing a deployed scrapper', () => {
    for (const pos of [null, { x: 5, y: 5 }]) {
      const s = blank()
      s.players[0].scrappers = [scrapper(1, { x: 0, y: 0 })]
      s.players[1].sections.push({ id: 'left', damage: 6, generators: ['generator-forklift-cell'], weapons: [] })
      s.players[1].scrappers = [scrapper(3, pos)]
      const g = run(s, { ...melee, target: { kind: 'section', id: 'left' } } as Action)
      expect(g.players[1].sections.map(x => x.id)).toEqual(['main'])
      expect(g.players[1].scrappers).toHaveLength(pos ? 1 : 0)
      expect(g.players[1].scrap).toBe(50 + 4 + (pos ? 0 : 2))
      // It is gone for good, but the other side can still be built.
      expect(isLegal(g, { type: 'expand', side: 'left' })).toBe(false)
      expect(isLegal(g, { type: 'expand', side: 'right' })).toBe(true)
    }
  })
  it('is only won once every garage section is destroyed', () => {
    const s = ready()
    s.players[1].sections[0].damage = MAIN.durability - 2
    s.players[1].sections.push({ id: 'left', damage: 7, generators: [], weapons: [] })
    s.players[1].scrappers = [scrapper(1, null), scrapper(2, { x: 8, y: 6 }), scrapper(3, null)]
    let g = run(s, melee)
    expect(g).toMatchObject({ phase: 'action', winner: null })
    expect(g.players[1].sections.map(x => x.id)).toEqual(['left'])
    // The main garage takes the scrapper parked in it, but not the one in the junkyard.
    expect(g.players[1].scrappers.map(c => c.bay)).toEqual([2, 3])
    g.players[0].scrappers.push(scrapper(2, { x: 1, y: 0 }))
    g = run(g, pass, { type: 'attack', source: { kind: 'scrapper', bay: 2 }, melee: true, target: { kind: 'section', id: 'left' } })
    expect(g).toMatchObject({ phase: 'over', winner: 0 })
  })
  it('fires garage weapons', () => {
    const s = blank()
    s.players[0].sections[0].weapons = [{ card: 'weapon-nail-gun', fired: false, disabledUntil: 0 }]
    s.players[1].workers[0].pos = { x: 4, y: 8 }
    const a: Action = { type: 'attack', source: { kind: 'section', id: 'main', slot: 0 }, melee: false, target: { kind: 'worker', id: 0 } }
    expect(run(s, a).players[1].workers[0].pos).toBeNull()
    s.players[1].workers[0].pos = { x: 4, y: 7 }
    expect(isLegal(s, a)).toBe(false)
  })
})

describe('attack area', () => {
  it('lights exactly the squares where enemy units can be attacked, throughout real games', () => {
    let hits = 0, misses = 0
    for (let seed = 1; seed <= 6; seed++) {
      let s = newGame(seed)
      while (s.phase !== 'over' && s.round < 25) {
        const foe = s.players[1 - s.current], legal = legalActions(s)
        const attacks = legal.flatMap(a => (a.type === 'attack' ? [a] : []))
        if (s.phase === 'action') for (const { source, melee } of [
          ...mounts(s.players[s.current]).map(source => ({ source, melee: false })),
          ...s.players[s.current].scrappers.map(c => ({ source: { kind: 'scrapper' as const, bay: c.bay }, melee: true })),
        ]) {
          const lit = new Set(attackArea(s, source, melee).map(p => `${p.x},${p.y}`))
          for (const t of targets(foe)) if (t.kind !== 'section') {
            const r = targetRect(s, 1 - s.current, t)!
            let on = false
            for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) on ||= lit.has(`${x},${y}`)
            const can = attacks.some(a => a.melee === melee && JSON.stringify([a.source, a.target]) === JSON.stringify([source, t]))
            expect(on).toBe(can)
            if (can) hits++
            else misses++
          }
        }
        s = applyAction(s, chooseAction(s))
      }
    }
    expect(hits).toBeGreaterThan(20)
    expect(misses).toBeGreaterThan(20)
  }, 30_000)
  it('leaves out a scrapper that is partly too close for an arc', () => {
    const s = blank()
    s.players[0].scrappers = [scrapper(1, { x: 5, y: 5 }, 'weapon-potato-cannon')]
    const aim = () => attackArea(s, { kind: 'scrapper', bay: 1 }, false)
    expect(aim()).toContainEqual({ x: 5, y: 3 })
    s.players[1].scrappers = [scrapper(1, { x: 5, y: 3 })]
    expect(aim()).not.toContainEqual({ x: 5, y: 3 })
  })
  it('stops a line at a heap, and is empty without the energy to fire', () => {
    const s = blank()
    Object.assign(s.heaps[1], { x: 5, y: 7 })
    s.players[0].sections[0].weapons = [{ card: 'weapon-railroad-spike-driver', fired: false, disabledUntil: 0 }]
    const gun = { kind: 'section', id: 'main', slot: 0 } as const
    const column = (x: number) => attackArea(s, gun, false).filter(p => p.x === x).map(p => p.y)
    expect(column(4)).toEqual([6, 7, 8, 9, 10, 11])
    expect(column(5)).toEqual([9, 10, 11])
    expect(column(2)).toEqual([])
    s.players[0].energy = 2
    expect(attackArea(s, gun, false)).toEqual([])
  })
})

describe('events', () => {
  const play = (s: GameState, card: string, target: any = null) => {
    s.players[0].hand = [card]
    return run(s, { type: 'event', card, target })
  }
  it('gains, steals and draws', () => {
    expect(play(blank(), 'event-lucky-haul').players[0]).toMatchObject({ scrap: 55, energy: 19, hand: [] })
    expect(play(blank(), 'event-jumper-cables').players[0]).toMatchObject({ scrap: 48, energy: 26 })
    const s = blank()
    s.players[1].scrap = 2
    const g = play(s, 'event-midnight-raid', { kind: 'heap', heap: 0 })
    expect(g.players.map(p => p.scrap)).toEqual([52, 0])
    expect(g.players[0].hand).toEqual([s.heaps[0].cards[0]])
  })
  it('damages and repairs', () => {
    expect(play(blank(), 'event-falling-crane', { kind: 'section', id: 'main' }).players[1].sections[0].damage).toBe(5)
    const s = blank()
    s.players[0].sections[0].damage = 3
    expect(play(s, 'event-duct-tape', { kind: 'section', id: 'main' }).players[0].sections[0].damage).toBe(0)
  })
  it('boosts movement and dice for the round only', () => {
    const g = play(blank(), 'event-nitro-boost')
    expect(g.players[0].extraMove).toBe(2)
    expect(run(g, pass, pass).players[0].extraMove).toBe(0)
    const s = blank()
    s.players[0].scrappers = [scrapper(1, { x: 5, y: 0 }, 'weapon-buzzsaw-arm')]
    const h = run(play(s, 'event-overclock'), pass,
      { type: 'attack', source: { kind: 'scrapper', bay: 1 }, melee: false, target: { kind: 'section', id: 'main' } })
    expect(h.log.find(l => l.dice)!.dice).toHaveLength(5)
    expect(h.players[0].extraDice).toBe(0)
  })
  it('disables a weapon this round and next', () => {
    const s = blank()
    s.players[1].scrappers = [scrapper(1, { x: 5, y: 10 }, 'weapon-buzzsaw-arm')]
    let g = play(s, 'event-magnet-storm', { kind: 'mount', mount: { kind: 'scrapper', bay: 1 } })
    const canFire = (x: GameState) => legalActions({ ...x, current: 1 }).some(a => a.type === 'attack' && !a.melee)
    expect(canFire(g)).toBe(false)
    g = run(g, pass, pass)
    expect(canFire(g)).toBe(false)
    g = run(g, pass, pass)
    g.players[1].energy = 5
    expect(canFire(g)).toBe(true)
  })
})

describe('rounds', () => {
  it('ends only on consecutive passes, moves the starter and resets energy', () => {
    const s = blank()
    let g = run(s, pass, { type: 'expand', side: 'left' })
    expect(g).toMatchObject({ round: 1, current: 0, passes: 0 })
    g = run(g, pass, pass)
    expect(g).toMatchObject({ round: 2, starter: 1, current: 1 })
    expect(g.players.map(p => p.energy)).toEqual([2, 2])
    expect(g.players[0].scrap).toBe(50)
  })
})

it('hides secrets from the other player', () => {
  const s = blank()
  s.players[0].hand = ['scrap-church-bell']
  s.players[1].hand = ['scrap-street-lamp']
  const text = JSON.stringify(viewFor(s, 1))
  expect(text).not.toContain('church-bell')
  expect(text).toContain('street-lamp')
  expect(text).not.toContain(s.heaps[0].cards[0])
})
