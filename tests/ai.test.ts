import { expect, it } from 'vitest'
import { MAIN } from '../src/engine/constants'
import { chooseAction } from '../src/ai/ai'
import { applyAction, isLegal } from '../src/engine/rules'
import { newGame } from '../src/engine/setup'
import { blank, scrapper } from './helpers'

it('plays only legal actions, and never lets hidden cards change its choice', () => {
  for (const seed of [11, 12]) {
    let s = newGame(seed)
    while (s.phase !== 'over' && s.round < 60) {
      const a = chooseAction(s)
      expect(isLegal(s, a)).toBe(true)
      const other = structuredClone(s)
      for (const h of other.heaps) h.cards.reverse()
      const foe = other.players[1 - s.current]
      foe.hand = foe.hand.map((_, i) => other.heaps[0].cards[i] ?? 'scrap-church-bell')
      other.rng = 999
      expect(chooseAction(other)).toEqual(a)
      s = applyAction(s, a)
    }
    expect(s.winner).not.toBeNull()
  }
}, 30_000)

it('takes a winning hit', () => {
  const s = blank()
  s.players[0].scrappers = [scrapper(1, { x: 5, y: 0 })]
  s.players[1].sections[0].damage = MAIN.durability - 2
  expect(applyAction(s, chooseAction(s)).winner).toBe(0)
})

it('saves up to arm a scrapper instead of building more unarmed ones', () => {
  let s = blank()
  const me = s.players[0]
  me.sections[0].generators = ['stock-generator', 'stock-generator', 'stock-generator', 'stock-generator']
  me.scrappers = [scrapper(1, null)]
  // Enough for a stock scrapper, but not for the weapon until the generator is recycled.
  me.scrap = 8
  me.hand = ['weapon-sun-lamp-laser', 'generator-moped-alternator']
  for (let i = 0; i < 20 && !s.players[0].scrappers[0].weapon; i++) s = applyAction(s, s.current === 0 ? chooseAction(s) : { type: 'pass' })
  expect(s.players[0].scrappers.map(c => c.weapon?.card)).toEqual(['weapon-sun-lamp-laser'])
})

it('sends out another worker instead of moving one that is parked at a heap', () => {
  const s = blank()
  s.players[0].scrap = 0
  Object.assign(s.players[0].workers[0], { pos: { x: 2, y: 8 }, dug: [2] })
  const a = chooseAction(s)
  expect(a.type === 'move' && a.unit.kind === 'worker' && a.unit.id !== 0).toBe(true)
})
