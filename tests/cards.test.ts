import { describe, expect, it } from 'vitest'
import { DECK, validateCards } from '../src/engine/cards'

describe('deck', () => {
  it('has 100 unique cards in the planned mix', () => {
    expect(new Set(DECK.map(c => c.id)).size).toBe(100)
    expect(new Set(DECK.map(c => c.name)).size).toBe(100)
    const n: Record<string, number> = {}
    for (const c of DECK) n[c.type] = (n[c.type] ?? 0) + 1
    expect(n).toEqual({ weapon: 24, torso: 16, legs: 16, event: 12, scrap: 16, generator: 16 })
  })
  it('keeps weapon ranges short of the far garage', () => {
    for (const c of DECK) if (c.type === 'weapon') expect(c.range).toBeLessThanOrEqual(8)
  })
  it('names the bad card and field', () => {
    const t = { id: 'x', type: 'torso', name: 'X', text: 'x', cost: 1, durability: 2, recycle: 0 }
    expect(() => validateCards([{ ...t, durability: 0 }])).toThrow(/"x".*"durability"/)
    expect(() => validateCards([t, t])).toThrow(/more than one/)
    expect(() => validateCards([{ ...t, type: 'robot' }])).toThrow(/"type"/)
    expect(() => validateCards([{ id: 'e', type: 'event', name: 'E', text: 'e', recycle: 0, scrapCost: 0, energyCost: 0, effects: [{ type: 'win' }] }]))
      .toThrow(/effects\[0\]/)
  })
})
