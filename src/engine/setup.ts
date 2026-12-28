import { BOARD, HAND_SIZE, HEAP_COUNT, START_GENERATORS, START_SCRAP, WORKERS } from './constants'
import { DECK, cardOf } from './cards'
import { flood, fits, occupied } from './board'
import { roll, shuffle } from './rng'
import type { GameState, Player, Pos } from './types'

/**
 * True if a scrapper can cross between the garages, a worker can reach every heap, and none of the units
 * already in the junkyard is boxed in.
 */
export function heapsAreFair(heaps: Pos[], units: { pos: Pos; size: number }[] = []): boolean {
  const grid = new Uint8Array(BOARD * BOARD)
  for (const h of heaps) {
    if (h.y < 2 || h.y > BOARD - 4 || !fits(grid, h.x, h.y, 2)) return false
    for (let y = h.y; y < h.y + 2; y++) for (let x = h.x; x < h.x + 2; x++) grid[y * BOARD + x] = 1
  }
  const row = Array.from({ length: BOARD }, (_, x) => ({ x, y: 0 }))
  const wide = flood(grid, row, 2)
  if (!row.some(({ x }) => wide[(BOARD - 2) * BOARD + x] >= 0)) return false
  const small = flood(grid, row, 1)
  if (!units.every(({ pos, size }) => (size === 2 ? wide : small)[pos.y * BOARD + pos.x] >= 0)) return false
  return heaps.every(h => [0, 1].some(i => [[h.x + i, h.y - 1], [h.x + i, h.y + 2], [h.x - 1, h.y + i], [h.x + 2, h.y + i]]
    .some(([x, y]) => x >= 0 && x < BOARD && small[y * BOARD + x] >= 0)))
}

export function placeHeaps(s: { rng: number }): Pos[] {
  for (;;) {
    const heaps = Array.from({ length: HEAP_COUNT }, () => ({ x: roll(s, 10) - 1, y: roll(s, 10) - 1 }))
    if (heapsAreFair(heaps)) return heaps
  }
}

/** Where new heaps land once the old ones are used up: up to `max` of them, clear of every unit. */
export function placeDrop(s: GameState, max: number): Pos[] {
  const grid = occupied({ ...s, heaps: [] })
  const units = s.players.flatMap(p => [
    ...p.workers.flatMap(u => (u.pos ? [{ pos: u.pos, size: 1 }] : [])),
    ...p.scrappers.flatMap(u => (u.pos ? [{ pos: u.pos, size: 2 }] : [])),
  ])
  const open: Pos[] = []
  for (let y = 2; y <= BOARD - 4; y++) for (let x = 0; x < BOARD - 1; x++) if (fits(grid, x, y, 2)) open.push({ x, y })
  for (let count = max; count > 0; count--) for (let tries = 0; tries < 200; tries++) {
    const heaps: Pos[] = []
    for (let left = open; heaps.length < count && left.length;) {
      const at = left[roll(s, left.length) - 1]
      heaps.push(at)
      left = left.filter(p => Math.abs(p.x - at.x) > 1 || Math.abs(p.y - at.y) > 1)
    }
    if (heaps.length === count && heapsAreFair(heaps, units)) return heaps
  }
  return []
}

export const income = (p: Player) =>
  p.sections.reduce((n, sec) => n + sec.generators.reduce((m, g) => m + cardOf(g, 'generator').energy, 0), 0)

export function newGame(seed: number, playerCount = 2): GameState {
  const src = { rng: seed | 0 }
  const deck = shuffle(src, DECK.map(c => c.id))
  const players: Player[] = Array.from({ length: playerCount }, () => ({
    scrap: START_SCRAP, energy: 0, hand: deck.splice(0, HAND_SIZE),
    sections: [{ id: 'main', damage: 0, generators: [...START_GENERATORS], weapons: [] }],
    lost: [],
    scrappers: [], workers: Array.from({ length: WORKERS }, (_, id) => ({ id, pos: null, dug: [] })),
    extraMove: 0, extraDice: 0,
  }))
  for (const p of players) p.energy = income(p)
  const heaps = placeHeaps(src).map(p => ({ ...p, cards: [] as string[] }))
  deck.forEach((c, i) => heaps[i % HEAP_COUNT].cards.push(c))
  const starter = roll(src, playerCount) - 1
  return {
    seed, rng: src.rng, round: 1, starter, current: starter, passes: 0,
    phase: 'action', pending: null, winner: null, drops: 0, heaps, players,
    log: [{ round: 1, player: starter, text: 'won the roll to start round 1' }],
  }
}
