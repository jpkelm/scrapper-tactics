import { BOARD, HAND_SIZE, HEAP_COUNT, START_GENERATORS, START_SCRAP, WORKERS } from './constants'
import { DECK, cardOf } from './cards'
import { flood, fits } from './board'
import { roll, shuffle } from './rng'
import type { GameState, Player, Pos } from './types'

/** True if a scrapper can cross between the garages and a worker can reach every heap. */
export function heapsAreFair(heaps: Pos[]): boolean {
  const grid = new Uint8Array(BOARD * BOARD)
  for (const h of heaps) {
    if (h.y < 2 || h.y > BOARD - 4 || !fits(grid, h.x, h.y, 2)) return false
    for (let y = h.y; y < h.y + 2; y++) for (let x = h.x; x < h.x + 2; x++) grid[y * BOARD + x] = 1
  }
  const row = Array.from({ length: BOARD }, (_, x) => ({ x, y: 0 }))
  const wide = flood(grid, row, 2)
  if (!row.some(({ x }) => wide[(BOARD - 2) * BOARD + x] >= 0)) return false
  const small = flood(grid, row, 1)
  return heaps.every(h => [0, 1].some(i => [[h.x + i, h.y - 1], [h.x + i, h.y + 2], [h.x - 1, h.y + i], [h.x + 2, h.y + i]]
    .some(([x, y]) => x >= 0 && x < BOARD && small[y * BOARD + x] >= 0)))
}

export function placeHeaps(s: { rng: number }): Pos[] {
  for (;;) {
    const heaps = Array.from({ length: HEAP_COUNT }, () => ({ x: roll(s, 10) - 1, y: roll(s, 10) - 1 }))
    if (heapsAreFair(heaps)) return heaps
  }
}

export const income = (p: Player) =>
  p.sections.reduce((n, sec) => n + sec.generators.reduce((m, g) => m + cardOf(g, 'generator').energy, 0), 0)

export function newGame(seed: number, playerCount = 2): GameState {
  const src = { rng: seed | 0 }
  const deck = shuffle(src, DECK.map(c => c.id))
  const players: Player[] = Array.from({ length: playerCount }, () => ({
    scrap: START_SCRAP, energy: 0, hand: deck.splice(0, HAND_SIZE),
    sections: [{ id: 'main', damage: 0, generators: [...START_GENERATORS], weapons: [] }],
    scrappers: [], workers: Array.from({ length: WORKERS }, (_, id) => ({ id, pos: null, dug: [] })),
    extraMove: 0, extraDice: 0,
  }))
  for (const p of players) p.energy = income(p)
  const heaps = placeHeaps(src).map(p => ({ ...p, cards: [] as string[] }))
  deck.forEach((c, i) => heaps[i % HEAP_COUNT].cards.push(c))
  const starter = roll(src, playerCount) - 1
  return {
    seed, rng: src.rng, round: 1, starter, current: starter, passes: 0,
    phase: 'action', pending: null, winner: null, heaps, players,
    log: [{ round: 1, player: starter, text: 'won the roll to start round 1' }],
  }
}
