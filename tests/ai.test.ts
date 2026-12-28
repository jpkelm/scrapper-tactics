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
