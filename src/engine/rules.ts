import {
  BOARD, EXPANSION, HEAP_COUNT, MAIN, MAX_HAND, MELEE_COST, MELEE_DAMAGE, CHEAT, DIG_COST, DIG_DEPTH, WORKER_DURABILITY,
} from './constants'
import { DECK, cardOf, getCard, needsTarget } from './cards'
import { covers, distance, moves, occupied, sectionRect, square, targetRect, unitPos } from './board'
import { roll, shuffle } from './rng'
import { income, placeDrop } from './setup'
import type {
  Action, CardType, Effect, EventTarget, GameState, Mount, MountRef, Player, Pos, Rect, Scrapper, Section, SectionId, Target, WeaponCard,
} from './types'

export const MELEE: Pick<WeaponCard, 'pattern' | 'minRange' | 'range'> = { pattern: 'radius', minRange: 1, range: 1 }

export const opponent = (s: GameState, player: number) => (player + 1) % s.players.length
export const sectionSpec = (id: SectionId) => (id === 'main' ? MAIN : EXPANSION)
export const scrapperDurability = (c: Scrapper) => cardOf(c.torso, 'torso').durability + cardOf(c.legs, 'legs').durability
export const bayNumbers = (p: Player) =>
  p.sections.flatMap(x => (x.id === 'main' ? [1, 2] : x.id === 'left' ? [3] : [4])).sort()
export const freeBays = (p: Player) => bayNumbers(p).filter(b => !p.scrappers.some(c => c.bay === b))
const baySection = (bay: number): SectionId => (bay <= 2 ? 'main' : bay === 3 ? 'left' : 'right')

export const sectionName = (id: SectionId) => (id === 'main' ? 'main garage' : `${id} expansion`)
export const targetName = (t: Target) =>
  t.kind === 'section' ? sectionName(t.id) : t.kind === 'worker' ? `Worker ${t.id + 1}` : `Scrapper ${t.bay}`

export function getMount(p: Player, m: MountRef): Mount | null {
  if (m.kind === 'scrapper') return p.scrappers.find(c => c.bay === m.bay)?.weapon ?? null
  return p.sections.find(x => x.id === m.id)?.weapons[m.slot] ?? null
}
export function mountRect(s: GameState, player: number, m: MountRef): Rect | null {
  if (m.kind === 'section') return sectionRect(player, m.id)
  const pos = unitPos(s, player, m)
  return pos && square(pos, 2)
}
export function mounts(p: Player): MountRef[] {
  return [
    ...p.scrappers.filter(c => c.weapon).map(c => ({ kind: 'scrapper' as const, bay: c.bay })),
    ...p.sections.flatMap(x => x.weapons.map((_, slot) => ({ kind: 'section' as const, id: x.id, slot }))),
  ]
}
/** Everything of a player's that can be hit: standing sections and units in the junkyard. */
export function targets(p: Player): Target[] {
  return [
    ...p.sections.map(x => ({ kind: 'section' as const, id: x.id })),
    ...p.scrappers.filter(c => c.pos).map(c => ({ kind: 'scrapper' as const, bay: c.bay })),
    ...p.workers.filter(w => w.pos).map(w => ({ kind: 'worker' as const, id: w.id })),
  ]
}
/** Durability left on a target. */
export function remaining(p: Player, t: Target): number {
  if (t.kind === 'worker') return WORKER_DURABILITY
  if (t.kind === 'section') return sectionSpec(t.id).durability - p.sections.find(x => x.id === t.id)!.damage
  const c = p.scrappers.find(x => x.bay === t.bay)!
  return scrapperDurability(c) - c.damage
}

type Reach = Pick<WeaponCard, 'pattern' | 'minRange' | 'range'>
/** Where an attack comes from and its firing area, or null if the current player cannot make it now. */
function readyAttack(s: GameState, source: MountRef, melee: boolean): { from: Rect; reach: Reach } | null {
  const me = s.players[s.current], from = mountRect(s, s.current, source)
  if (!from || (source.kind === 'scrapper' && me.scrappers.find(c => c.bay === source.bay)!.attacked)) return null
  if (melee) return source.kind === 'scrapper' && me.energy >= MELEE_COST ? { from, reach: MELEE } : null
  const m = getMount(me, source)
  if (!m || m.fired || m.disabledUntil >= s.round) return null
  const reach = cardOf(m.card, 'weapon')
  return reach.energyCost <= me.energy ? { from, reach } : null
}

function attacks(s: GameState): Action[] {
  const me = s.players[s.current], foe = opponent(s, s.current)
  const foeTargets = targets(s.players[foe]).map(t => ({ t, rect: targetRect(s, foe, t)! }))
  const grid = occupied(s)
  const out: Action[] = []
  const add = (source: MountRef, melee: boolean) => {
    const ready = readyAttack(s, source, melee)
    if (ready) for (const { t, rect } of foeTargets) if (covers(ready.reach, ready.from, rect, grid)) out.push({ type: 'attack', source, melee, target: t })
  }
  for (const source of mounts(me)) add(source, false)
  for (const c of me.scrappers) add({ kind: 'scrapper', bay: c.bay }, true)
  return out
}

/** Junkyard squares where an enemy could be hit right now. Empty if the attack cannot be made. */
export function attackArea(s: GameState, source: MountRef, melee: boolean): Pos[] {
  const ready = readyAttack(s, source, melee)
  if (!ready) return []
  const grid = occupied(s), heaps = occupied(s, { units: false }), out: Pos[] = []
  // Range is measured to a unit's nearest square, so one that is partly too close cannot be hit at all.
  const foe = opponent(s, s.current)
  const tooClose = targets(s.players[foe]).flatMap(t => (t.kind === 'section' ? [] : [targetRect(s, foe, t)!]))
    .filter(r => distance(ready.from, r) < ready.reach.minRange)
  const inside = (r: Rect, x: number, y: number) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h
  for (let y = 0; y < BOARD; y++) for (let x = 0; x < BOARD; x++)
    if (!heaps[y * BOARD + x] && !tooClose.some(r => inside(r, x, y)) && covers(ready.reach, ready.from, { x, y, w: 1, h: 1 }, grid)) out.push({ x, y })
  return out
}

function eventTargets(s: GameState, effects: Effect[]): (EventTarget | null)[] {
  const me = s.players[s.current], foe = s.players[opponent(s, s.current)]
  switch (effects.find(needsTarget)?.type) {
    case 'damage': return targets(foe)
    case 'repair': return [
      ...me.sections.filter(x => x.damage).map(x => ({ kind: 'section' as const, id: x.id })),
      ...me.scrappers.filter(c => c.damage).map(c => ({ kind: 'scrapper' as const, bay: c.bay })),
    ]
    case 'disable': return mounts(foe).map(mount => ({ kind: 'mount' as const, mount }))
    case 'draw': return s.heaps.flatMap((h, heap) => (h.cards.length ? [{ kind: 'heap' as const, heap }] : []))
    default: return [null]
  }
}

/** Every action the current player may take. */
export function legalActions(s: GameState): Action[] {
  if (s.phase === 'over') return []
  if (s.phase === 'dig') return s.pending!.cards.map((_, index) => ({ type: 'choose', index }))

  const p = s.players[s.current]
  const out: Action[] = [{ type: 'pass' }]
  const hand = <T extends CardType>(type: T) => p.hand.filter(id => getCard(id).type === type).map(id => cardOf(id, type))

  for (const w of p.workers) for (const { to } of moves(s, s.current, { kind: 'worker', id: w.id }))
    out.push({ type: 'move', unit: { kind: 'worker', id: w.id }, to })
  for (const c of p.scrappers) for (const { to } of moves(s, s.current, { kind: 'scrapper', bay: c.bay }))
    out.push({ type: 'move', unit: { kind: 'scrapper', bay: c.bay }, to })
  if (p.energy >= DIG_COST && p.hand.length < MAX_HAND) for (const w of p.workers) if (w.pos) s.heaps.forEach((h, heap) => {
    if (h.cards.length && !w.dug.includes(heap) && distance(square(w.pos!, 1), square(h, 2)) === 1) out.push({ type: 'dig', worker: w.id, heap })
  })

  const torsos = [cardOf('stock-torso', 'torso'), ...hand('torso')], legs = [cardOf('stock-legs', 'legs'), ...hand('legs')]
  for (const bay of freeBays(p)) for (const t of torsos) for (const l of legs)
    if (t.cost + l.cost <= p.scrap) out.push({ type: 'build', torso: t.id, legs: l.id, bay })

  for (const g of [cardOf('stock-generator', 'generator'), ...hand('generator')]) if (g.cost <= p.scrap)
    for (const x of p.sections) if (x.generators.length < sectionSpec(x.id).generatorSlots)
      out.push({ type: 'generator', card: g.id, section: x.id })

  if (p.scrap >= EXPANSION.cost) for (const side of ['left', 'right'] as const)
    if (!p.lost.includes(side) && !p.sections.some(x => x.id === side)) out.push({ type: 'expand', side })

  for (const w of hand('weapon')) if (w.cost <= p.scrap) {
    for (const c of p.scrappers) if (!c.weapon) out.push({ type: 'attach', card: w.id, to: { kind: 'scrapper', bay: c.bay } })
    for (const x of p.sections) if (x.weapons.length < sectionSpec(x.id).weaponSlots)
      out.push({ type: 'attach', card: w.id, to: { kind: 'section', id: x.id } })
  }
  out.push(...attacks(s))
  for (const e of hand('event')) if (e.scrapCost <= p.scrap && e.energyCost <= p.energy)
    for (const target of eventTargets(s, e.effects)) out.push({ type: 'event', card: e.id, target })
  for (const card of p.hand) out.push({ type: 'recycle', card })
  return out
}

const log = (s: GameState, player: number | null, text: string, dice?: number[], die?: number) =>
  s.log.push({ round: s.round, player, text, ...(dice && { dice, die }) })
const discard = (p: Player, id: string) => {
  const i = p.hand.indexOf(id)
  if (i >= 0) p.hand.splice(i, 1)
}
const recycle = (ids: string[]) => ids.reduce((n, id) => n + getCard(id).recycle, 0)
const scrapperCards = (c: Scrapper) => [c.torso, c.legs, ...(c.weapon ? [c.weapon.card] : [])]
const newMount = (card: string): Mount => ({ card, fired: false, disabledUntil: 0 })

function dealDamage(s: GameState, player: number, t: Target, amount: number) {
  const p = s.players[player]
  if (amount < remaining(p, t)) {
    if (t.kind === 'section') p.sections.find(x => x.id === t.id)!.damage += amount
    else if (t.kind === 'scrapper') p.scrappers.find(c => c.bay === t.bay)!.damage += amount
    return
  }
  if (t.kind === 'worker') {
    p.workers.find(w => w.id === t.id)!.pos = null
    return log(s, player, `lost ${targetName(t)}, which returns to the garage`)
  }
  let cards: string[]
  if (t.kind === 'scrapper') {
    cards = scrapperCards(p.scrappers.find(c => c.bay === t.bay)!)
    p.scrappers = p.scrappers.filter(c => c.bay !== t.bay)
  } else {
    const sec: Section = p.sections.find(x => x.id === t.id)!
    const parked = p.scrappers.filter(c => !c.pos && baySection(c.bay) === t.id)
    cards = [...sec.generators, ...sec.weapons.map(m => m.card), ...parked.flatMap(scrapperCards)]
    p.sections = p.sections.filter(x => x !== sec)
    p.lost.push(sec.id)
    p.scrappers = p.scrappers.filter(c => !parked.includes(c))
  }
  const gained = recycle(cards)
  p.scrap += gained
  log(s, player, `lost ${t.kind === 'section' ? 'the ' : ''}${targetName(t)}${gained ? ` and recovered ${gained} scrap` : ''}`)
  if (!p.sections.length) {
    s.phase = 'over'
    s.winner = opponent(s, player)
    log(s, s.winner, 'won the game')
  }
}

function applyEffect(s: GameState, e: Effect, target: EventTarget | null) {
  const p = s.players[s.current], foeIndex = opponent(s, s.current), foe = s.players[foeIndex]
  switch (e.type) {
    case 'gainScrap': p.scrap += e.amount; break
    case 'gainEnergy': p.energy += e.amount; break
    case 'extraMove': p.extraMove += e.amount; break
    case 'extraDice': p.extraDice += e.amount; break
    case 'stealScrap': {
      const n = Math.min(e.amount, foe.scrap)
      foe.scrap -= n
      p.scrap += n
      break
    }
    case 'damage': dealDamage(s, foeIndex, target as Target, e.amount); break
    case 'repair': {
      const t = target as Target
      const hurt = t.kind === 'section' ? p.sections.find(x => x.id === t.id)! : p.scrappers.find(c => t.kind === 'scrapper' && c.bay === t.bay)!
      hurt.damage = Math.max(0, hurt.damage - e.amount)
      break
    }
    case 'disable': if (target?.kind === 'mount') getMount(foe, target.mount)!.disabledUntil = s.round + e.rounds; break
    case 'draw': if (target?.kind === 'heap') p.hand.push(...s.heaps[target.heap].cards.splice(0, Math.min(e.amount, MAX_HAND - p.hand.length))); break
  }
}

/**
 * Once every heap is used up, every card that has been removed from the game drops in again as new heaps.
 */
function dropScrap(s: GameState) {
  if (s.phase !== 'action' || s.heaps.some(h => h.cards.length)) return
  const held = new Set(s.players.flatMap(p => [
    ...p.hand, ...p.sections.flatMap(x => [...x.generators, ...x.weapons.map(m => m.card)]), ...p.scrappers.flatMap(scrapperCards),
  ]))
  const cards = DECK.map(c => c.id).filter(id => !held.has(id))
  const spots = placeDrop(s, Math.min(HEAP_COUNT, cards.length))
  if (!spots.length) return
  s.heaps = spots.map(p => ({ ...p, cards: [] }))
  shuffle(s, cards).forEach((id, i) => s.heaps[i % spots.length].cards.push(id))
  for (const p of s.players) for (const w of p.workers) w.dug = []
  s.drops++
  log(s, null, `More scrap drops from above, forming ${spots.length} new heap${spots.length > 1 ? 's' : ''}`)
}

function startRound(s: GameState) {
  s.round++
  s.passes = 0
  s.starter = (s.starter + 1) % s.players.length
  s.current = s.starter
  for (const p of s.players) {
    p.energy = income(p)
    p.extraMove = p.extraDice = 0
    for (const c of p.scrappers) c.attacked = false
    for (const w of p.workers) w.dug = []
    for (const m of mounts(p)) getMount(p, m)!.fired = false
  }
  log(s, null, `Round ${s.round} begins`)
}

function eventTargetName(t: EventTarget | null, foe: Player) {
  if (!t) return ''
  if (t.kind === 'heap') return ` on heap ${t.heap + 1}`
  if (t.kind === 'mount') return ` on ${getCard(getMount(foe, t.mount)!.card).name}`
  return ` on ${targetName(t)}`
}

const same = (a: unknown, b: unknown): boolean => {
  if (a === b) return true
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return false
  const ka = Object.keys(a), kb = Object.keys(b)
  return ka.length === kb.length && ka.every(k => same((a as any)[k], (b as any)[k]))
}
/** Deep copy, except that log entries never change and so are shared. */
const copy = (s: GameState): GameState => ({ ...structuredClone({ ...s, log: [] }), log: [...s.log] })
/** For testing: gives every player scrap and energy. Not an action, so the computer can never choose it. */
export function cheat(prev: GameState): GameState {
  if (prev.phase === 'over') return prev
  const s = copy(prev)
  for (const p of s.players) { p.scrap += CHEAT.scrap; p.energy += CHEAT.energy }
  log(s, null, `Cheat: both sides gain ${CHEAT.scrap} scrap and ${CHEAT.energy} energy`)
  return s
}
export const isLegal = (s: GameState, a: Action) => legalActions(s).some(x => same(x, a))

/** Returns the state after an action. The given state is not changed. Throws if the action is illegal. */
export function applyAction(prev: GameState, a: Action): GameState {
  if (!isLegal(prev, a)) throw new Error(`Illegal action: ${JSON.stringify(a)}`)
  const s = copy(prev)
  const me = s.current, p = s.players[me], foe = opponent(s, me)

  switch (a.type) {
    case 'pass':
      log(s, me, 'passed')
      if (++s.passes >= s.players.length) startRound(s)
      else s.current = foe
      return s
    case 'recycle': {
      const card = getCard(a.card)
      discard(p, a.card)
      p.scrap += card.recycle
      log(s, me, `recycled ${card.name} for ${card.recycle} scrap`)
      dropScrap(s)
      return s
    }
    case 'dig': {
      p.energy -= DIG_COST
      p.workers.find(x => x.id === a.worker)!.dug.push(a.heap)
      s.pending = { heap: a.heap, cards: s.heaps[a.heap].cards.splice(0, DIG_DEPTH) }
      s.phase = 'dig'
      log(s, me, `dug in heap ${a.heap + 1}`)
      return s
    }
    case 'choose': {
      const { heap, cards } = s.pending!
      p.hand.push(...cards.splice(a.index, 1))
      s.heaps[heap].cards.push(...shuffle(s, cards))
      s.pending = null
      s.phase = 'action'
      break
    }
    case 'move': {
      const { unit } = a
      p.energy -= moves(s, me, unit).find(m => m.to.x === a.to.x && m.to.y === a.to.y)!.cost
      const u = unit.kind === 'worker' ? p.workers.find(w => w.id === unit.id)! : p.scrappers.find(c => c.bay === unit.bay)!
      log(s, me, `${u.pos ? 'moved' : 'deployed'} ${targetName(unit)}`)
      u.pos = { ...a.to }
      break
    }
    case 'build': {
      const t = cardOf(a.torso, 'torso'), l = cardOf(a.legs, 'legs')
      p.scrap -= t.cost + l.cost
      discard(p, a.torso)
      discard(p, a.legs)
      p.scrappers.push({ bay: a.bay, torso: a.torso, legs: a.legs, weapon: null, damage: 0, pos: null, attacked: false })
      log(s, me, `built Scrapper ${a.bay} from ${t.name} and ${l.name}`)
      break
    }
    case 'generator': {
      const g = cardOf(a.card, 'generator')
      p.scrap -= g.cost
      discard(p, a.card)
      p.sections.find(x => x.id === a.section)!.generators.push(a.card)
      log(s, me, `connected ${g.name} (+${g.energy} energy each round)`)
      break
    }
    case 'expand':
      p.scrap -= EXPANSION.cost
      p.sections.push({ id: a.side, damage: 0, generators: [], weapons: [] })
      log(s, me, `added the ${sectionName(a.side)}`)
      break
    case 'attach': {
      const { to } = a
      p.scrap -= cardOf(a.card, 'weapon').cost
      discard(p, a.card)
      if (to.kind === 'scrapper') p.scrappers.find(c => c.bay === to.bay)!.weapon = newMount(a.card)
      else p.sections.find(x => x.id === to.id)!.weapons.push(newMount(a.card))
      log(s, me, `attached ${getCard(a.card).name} to ${to.kind === 'section' ? 'the ' : ''}${targetName(to)}`)
      break
    }
    case 'attack': {
      const { source } = a
      let damage = MELEE_DAMAGE, dice: number[] | undefined, die: number | undefined, name = 'a physical hit'
      if (source.kind === 'scrapper') p.scrappers.find(c => c.bay === source.bay)!.attacked = true
      if (a.melee) p.energy -= MELEE_COST
      else {
        const m = getMount(p, source)!, w = cardOf(m.card, 'weapon')
        p.energy -= w.energyCost
        m.fired = true
        dice = Array.from({ length: w.dice + p.extraDice }, () => roll(s, w.die))
        die = w.die
        p.extraDice = 0
        damage = dice.reduce((x, y) => x + y, 0)
        name = w.name
      }
      log(s, me, `hit the enemy ${targetName(a.target)} with ${name} for ${damage} damage`, dice, die)
      dealDamage(s, foe, a.target, damage)
      break
    }
    case 'event': {
      const e = cardOf(a.card, 'event')
      p.scrap -= e.scrapCost
      p.energy -= e.energyCost
      discard(p, a.card)
      log(s, me, `played ${e.name}${eventTargetName(a.target, s.players[foe])}`)
      for (const x of e.effects) applyEffect(s, x, a.target)
      break
    }
  }
  s.passes = 0
  dropScrap(s)
  if (s.phase !== 'over') s.current = foe
  return s
}

export const HIDDEN = 'hidden'
/** What one player is allowed to see: other hands, heap contents and the random seed are blanked. */
export function viewFor(s: GameState, player: number): GameState {
  const v = copy(s)
  const hide = (a: string[]) => a.map(() => HIDDEN)
  v.seed = v.rng = 0
  v.players.forEach((p, i) => { if (i !== player) p.hand = hide(p.hand) })
  for (const h of v.heaps) h.cards = hide(h.cards)
  if (v.pending && v.current !== player) v.pending.cards = hide(v.pending.cards)
  return v
}
