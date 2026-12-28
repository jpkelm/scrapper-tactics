import { describe, expect, it } from 'vitest'
import { covers, distance, movePath, moves, occupied, sectionRect } from '../src/engine/board'
import { heapsAreFair, newGame } from '../src/engine/setup'
import { blank, scrapper } from './helpers'

const at = (x: number, y: number, n = 1) => ({ x, y, w: n, h: n })
const none = new Uint8Array(144)
/** Where a unit can go for 1 energy. */
const near = (...a: Parameters<typeof moves>) => moves(...a).filter(m => m.cost === 1).map(m => m.to)

describe('setup', () => {
  it('deals 4 cards each and splits the rest evenly; every seed has a crossing', () => {
    for (let seed = 0; seed < 300; seed++) {
      const s = newGame(seed)
      expect(heapsAreFair(s.heaps)).toBe(true)
      expect(s.players.map(p => p.hand.length)).toEqual([4, 4])
      expect(s.heaps.map(h => h.cards.length)).toEqual([19, 19, 18, 18, 18])
      expect(s.players[0]).toMatchObject({ scrap: 3, energy: 2 })
    }
    expect(newGame(7)).toEqual(newGame(7))
  })
  it('allows side-by-side heaps but not a wall', () => {
    const y = 5
    expect(heapsAreFair([0, 2, 4, 6, 8].map(x => ({ x, y })))).toBe(true)
    // Gaps of one square: no scrapper fits through.
    expect(heapsAreFair([1, 4, 7, 9].map(x => ({ x, y })))).toBe(false)
    expect(heapsAreFair([{ x: 0, y }, { x: 1, y: 6 }])).toBe(false)
    expect(heapsAreFair([{ x: 0, y: 1 }])).toBe(false)
  })
})

describe('movement', () => {
  it('deploys only onto clear squares touching a garage section, for 1 energy', () => {
    const s = blank(), unit = { kind: 'worker', id: 0 } as const
    s.players[0].energy = 9
    const columns = () => moves(s, 0, unit).map(m => { expect(m).toMatchObject({ to: { y: 11 }, cost: 1 }); return m.to.x }).sort((a, b) => a - b)
    expect(columns()).toEqual([3, 4, 5, 6, 7, 8])
    // Extra movement does not help a unit out of the garage.
    s.players[0].extraMove = 2
    s.players[0].workers[1].pos = { x: 4, y: 11 }
    expect(columns()).toEqual([3, 5, 6, 7, 8])
    s.players[0].sections.push({ id: 'left', damage: 0, generators: [], weapons: [] })
    expect(columns()).toEqual([0, 1, 2, 3, 5, 6, 7, 8])
    expect(movePath(s, 0, unit, { x: 0, y: 11 })).toEqual([{ x: 0, y: 11 }])
    s.players[0].scrappers = [scrapper(1, null)]
    const big = moves(s, 0, { kind: 'scrapper', bay: 1 })
    expect(big.every(m => m.to.y === 10 && m.cost === 1)).toBe(true)
    expect(big.map(m => m.to.x).sort((a, b) => a - b)).toEqual([0, 1, 2, 5, 6, 7, 8])
    s.players[0].energy = 0
    expect(moves(s, 0, unit)).toEqual([])
  })
  it('moves scrappers up to their legs allow, never through anything', () => {
    const s = blank()
    s.players[0].scrappers = [scrapper(1, { x: 5, y: 5 })]
    s.players[1].workers[0].pos = { x: 7, y: 6 }
    const d = near(s, 0, { kind: 'scrapper', bay: 1 })
    expect(d).toContainEqual({ x: 5, y: 3 })
    expect(d).not.toContainEqual({ x: 5, y: 2 })
    // The worker at 7,6 blocks the squares to the right, and there is no jumping past it.
    expect(d).not.toContainEqual({ x: 6, y: 5 })
    expect(d).not.toContainEqual({ x: 7, y: 5 })
    s.players[0].scrappers[0].legs = 'legs-pogo-springs'
    expect(near(s, 0, { kind: 'scrapper', bay: 1 })).toContainEqual({ x: 5, y: 2 })
  })
  it('goes any distance in one move for 1 energy per stretch, as far as the energy lasts', () => {
    const s = blank(), unit = { kind: 'worker', id: 0 } as const
    s.players[0].workers[0].pos = { x: 5, y: 11 }
    const cost = (y: number) => moves(s, 0, unit).find(m => m.to.x === 5 && m.to.y === y)?.cost
    expect([10, 8, 7, 5, 4, 0].map(cost)).toEqual([1, 1, 2, 2, 3, 4])
    s.players[0].energy = 2
    expect([5, 4].map(cost)).toEqual([2, undefined])
    s.players[0].extraMove = 2
    expect([6, 1].map(cost)).toEqual([1, 2])
    s.players[0].energy = 0
    expect(moves(s, 0, unit)).toEqual([])
  })
  it('charges for the way around obstacles', () => {
    const s = blank(), unit = { kind: 'worker', id: 0 } as const
    s.players[0].workers[0].pos = { x: 0, y: 7 }
    // Up past the heap at 0,5 means going around its right side.
    expect(moves(s, 0, unit).find(m => m.to.x === 0 && m.to.y === 4)!.cost).toBe(3)
    const path = movePath(s, 0, unit, { x: 0, y: 4 })
    expect(path).toHaveLength(8)
    expect(path[0]).toEqual({ x: 0, y: 7 })
    expect(path.every(({ x, y }) => !occupied(s, { units: false })[y * 12 + x])).toBe(true)
    expect(path.slice(1).every((p, i) => Math.abs(p.x - path[i].x) + Math.abs(p.y - path[i].y) === 1)).toBe(true)
  })
})

describe('firing areas', () => {
  it('measures in cardinal steps', () => {
    expect(distance(at(0, 0), at(1, 0))).toBe(1)
    expect(distance(at(0, 0, 2), at(2, 2, 2))).toBe(2)
    expect(distance(at(3, 0, 2), sectionRect(1, 'main'))).toBe(1)
  })
  it('radius covers any direction', () => {
    const w = { pattern: 'radius', minRange: 1, range: 3 } as const
    expect(covers(w, at(5, 5), at(6, 7), none)).toBe(true)
    expect(covers(w, at(5, 5), at(7, 7), none)).toBe(false)
  })
  it('line needs alignment and a clear path', () => {
    const w = { pattern: 'line', minRange: 1, range: 6 } as const
    expect(covers(w, at(5, 5), at(5, 1), none)).toBe(true)
    expect(covers(w, at(5, 5), at(6, 1), none)).toBe(false)
    expect(covers(w, at(0, 5), at(6, 5), none)).toBe(true)
    expect(covers(w, at(0, 5), at(7, 5), none)).toBe(false)
    const s = blank()
    s.players[1].workers[0].pos = { x: 5, y: 3 }
    expect(covers(w, at(5, 5), at(5, 1), occupied(s))).toBe(false)
    expect(covers(w, at(5, 5), at(5, 3), occupied(s))).toBe(true)
    expect(covers(w, at(5, 5, 2), at(5, 1, 2), occupied(s))).toBe(true)
  })
  it('arc ignores obstacles but has a minimum', () => {
    const w = { pattern: 'arc', minRange: 3, range: 6 } as const
    expect(covers(w, at(5, 5), at(5, 3), none)).toBe(false)
    expect(covers(w, at(5, 5), at(5, 1), new Uint8Array(144).fill(1))).toBe(true)
  })
})
