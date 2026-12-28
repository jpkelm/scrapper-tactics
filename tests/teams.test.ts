import { expect, it } from 'vitest'
import { COLORS, teamsFor } from '../src/ui/teams'

it('gives the players two different colors, every pairing about equally often', () => {
  const seen = new Map<string, number>()
  for (let seed = 1; seed <= 12000; seed++) {
    const [you, computer] = teamsFor(seed)
    expect(you).not.toBe(computer)
    expect(COLORS).toContain(you)
    expect(COLORS).toContain(computer)
    seen.set(`${you} ${computer}`, (seen.get(`${you} ${computer}`) ?? 0) + 1)
  }
  expect(seen.size).toBe(12)
  for (const n of seen.values()) { expect(n).toBeGreaterThan(850); expect(n).toBeLessThan(1150) }
  expect(teamsFor(645306)).toEqual(teamsFor(645306))
})
