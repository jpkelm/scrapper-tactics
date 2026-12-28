import { expect, it } from 'vitest'
import { DECK, cardOf } from '../src/engine/cards'
import { patternCells } from '../src/ui/describe'

const count = (id: string) => patternCells(cardOf(id, 'weapon')).hits.length

it('draws the squares each pattern can hit around a 2x2 scrapper', () => {
  expect(count('weapon-buzzsaw-arm')).toBe(8) // radius 1: the 8 squares touching it
  expect(count('weapon-nail-gun')).toBe(2 * 4 * 4) // line 4: 2 squares wide, 4 long, 4 ways
  expect(count('weapon-tire-iron-flail')).toBe(8 + 12) // radius 2
  expect(count('weapon-potato-cannon')).toBe(12 + 16 + 20 + 24) // arc 2-5 leaves out the touching squares
})

it('fits every weapon on its grid', () => {
  for (const c of DECK) if (c.type === 'weapon') {
    const { size, hits } = patternCells(c)
    expect(hits.some(h => h.x === 0)).toBe(true)
    expect(hits.some(h => h.x === size - 1)).toBe(true)
  }
})
