import { BOARD, GARAGE_DEPTH, MOVE_COST, WORKER_MOVE } from './constants'
import { cardOf } from './cards'
import type { GameState, Pos, Rect, Scrapper, SectionId, Target, UnitRef, WeaponCard } from './types'

/** Junkyard squares are x,y 0-11. Garages sit just off the board: player 0 below, player 1 above. */
const SECTION_X: Record<SectionId, [number, number]> = { left: [0, 3], main: [3, 6], right: [9, 3] }

export function sectionRect(player: number, id: SectionId): Rect {
  const [x, w] = SECTION_X[id]
  return { x, w, y: player === 0 ? BOARD : -GARAGE_DEPTH, h: GARAGE_DEPTH }
}
export const unitSize = (u: UnitRef) => (u.kind === 'worker' ? 1 : 2)
export const square = (p: Pos, size: number): Rect => ({ x: p.x, y: p.y, w: size, h: size })

export function unitPos(s: GameState, player: number, u: UnitRef): Pos | null {
  const p = s.players[player]
  return (u.kind === 'worker' ? p.workers.find(w => w.id === u.id) : p.scrappers.find(c => c.bay === u.bay))?.pos ?? null
}
export function targetRect(s: GameState, player: number, t: Target): Rect | null {
  if (t.kind === 'section') return s.players[player].sections.some(x => x.id === t.id) ? sectionRect(player, t.id) : null
  const pos = unitPos(s, player, t)
  return pos && square(pos, unitSize(t))
}

/** Squares between two areas, counted in cardinal steps. Touching areas are 1 apart. */
export function distance(a: Rect, b: Rect): number {
  const dx = Math.max(0, b.x - (a.x + a.w - 1), a.x - (b.x + b.w - 1))
  const dy = Math.max(0, b.y - (a.y + a.h - 1), a.y - (b.y + b.h - 1))
  return dx + dy
}

/** Occupied junkyard squares, indexed y * BOARD + x. */
export function occupied(s: GameState, opts: { units?: boolean; except?: Pos | null } = {}): Uint8Array {
  const g = new Uint8Array(BOARD * BOARD)
  const fill = (p: Pos, size: number) => {
    for (let y = p.y; y < p.y + size; y++) for (let x = p.x; x < p.x + size; x++) g[y * BOARD + x] = 1
  }
  for (const h of s.heaps) fill(h, 2)
  if (opts.units !== false) for (const p of s.players) {
    for (const w of p.workers) if (w.pos && w.pos !== opts.except) fill(w.pos, 1)
    for (const c of p.scrappers) if (c.pos && c.pos !== opts.except) fill(c.pos, 2)
  }
  return g
}

export function fits(grid: Uint8Array, x: number, y: number, size: number): boolean {
  if (x < 0 || y < 0 || x + size > BOARD || y + size > BOARD) return false
  for (let j = y; j < y + size; j++) for (let i = x; i < x + size; i++) if (grid[j * BOARD + i]) return false
  return true
}

/** Steps from the nearest start square to every square a unit can stand on; -1 where unreachable. */
export function flood(grid: Uint8Array, starts: Pos[], size: number, max = Infinity): Int16Array {
  const dist = new Int16Array(BOARD * BOARD).fill(-1)
  const queue: Pos[] = []
  for (const p of starts) if (fits(grid, p.x, p.y, size) && dist[p.y * BOARD + p.x] < 0) {
    dist[p.y * BOARD + p.x] = 0
    queue.push(p)
  }
  for (let i = 0; i < queue.length; i++) {
    const { x, y } = queue[i]
    const d = dist[y * BOARD + x]
    if (d >= max) continue
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy
      if (!fits(grid, nx, ny, size) || dist[ny * BOARD + nx] >= 0) continue
      dist[ny * BOARD + nx] = d + 1
      queue.push({ x: nx, y: ny })
    }
  }
  return dist
}

/** Junkyard squares touching a player's standing garage sections. */
export function deploySquares(s: GameState, player: number, size: number): Pos[] {
  const y = player === 0 ? BOARD - size : 0
  const xs = new Set<number>()
  for (const sec of s.players[player].sections) {
    const r = sectionRect(player, sec.id)
    for (let x = r.x - size + 1; x < r.x + r.w; x++) if (x >= 0 && x + size <= BOARD) xs.add(x)
  }
  return [...xs].map(x => ({ x, y }))
}

export const scrapperMove = (c: Scrapper) => cardOf(c.legs, 'legs').move

/** Squares a unit covers for each payment of MOVE_COST. */
function stride(s: GameState, player: number, u: UnitRef): number {
  const p = s.players[player]
  return (u.kind === 'worker' ? WORKER_MOVE : scrapperMove(p.scrappers.find(c => c.bay === u.bay)!)) + p.extraMove
}
/** Steps to every square from where a unit is, or from the squares it can be deployed to. */
function steps(s: GameState, player: number, u: UnitRef, max?: number): Int16Array {
  const pos = unitPos(s, player, u), size = unitSize(u)
  return flood(occupied(s, { except: pos }), pos ? [pos] : deploySquares(s, player, size), size, max)
}

/** Everywhere a unit can go in one move with the energy its player has, and what each would cost. One in the garage can only be deployed next to it. */
export function moves(s: GameState, player: number, u: UnitRef): { to: Pos; cost: number }[] {
  const each = stride(s, player, u), pays = Math.floor(s.players[player].energy / MOVE_COST)
  if (!pays) return []
  if (!unitPos(s, player, u)) {
    const grid = occupied(s), size = unitSize(u)
    return deploySquares(s, player, size).filter(p => fits(grid, p.x, p.y, size)).map(to => ({ to, cost: MOVE_COST }))
  }
  const out: { to: Pos; cost: number }[] = []
  steps(s, player, u, each * pays).forEach((d, i) => {
    if (d > 0) out.push({ to: { x: i % BOARD, y: Math.floor(i / BOARD) }, cost: Math.ceil(d / each) * MOVE_COST })
  })
  return out
}

/** The squares a unit passes through on its way to `to`, both ends included. */
export function movePath(s: GameState, player: number, u: UnitRef, to: Pos): Pos[] {
  const dist = steps(s, player, u), path = [to]
  for (let d = dist[to.y * BOARD + to.x]; d > 0; d--) {
    const { x, y } = path[0]
    path.unshift([[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => ({ x: x + dx, y: y + dy }))
      .find(p => p.x >= 0 && p.y >= 0 && p.x < BOARD && p.y < BOARD && dist[p.y * BOARD + p.x] === d - 1)!)
  }
  return path
}

/** Whether a weapon's firing area, from one area, covers another. `grid` holds what blocks line weapons. */
export function covers(w: Pick<WeaponCard, 'pattern' | 'minRange' | 'range'>, from: Rect, to: Rect, grid: Uint8Array): boolean {
  const d = distance(from, to)
  if (d < w.minRange || d > w.range) return false
  if (w.pattern !== 'line') return true
  const x0 = Math.max(from.x, to.x), x1 = Math.min(from.x + from.w, to.x + to.w)
  const y0 = Math.max(from.y, to.y), y1 = Math.min(from.y + from.h, to.y + to.h)
  const blocked = (x: number, y: number) => x >= 0 && y >= 0 && x < BOARD && y < BOARD && grid[y * BOARD + x] === 1
  const clear = (a: number, b: number, at: (i: number) => boolean) => {
    for (let i = a; i < b; i++) if (at(i)) return false
    return true
  }
  for (let x = x0; x < x1; x++) {
    const [a, b] = from.y < to.y ? [from.y + from.h, to.y] : [to.y + to.h, from.y]
    if (clear(a, b, y => blocked(x, y))) return true
  }
  for (let y = y0; y < y1; y++) {
    const [a, b] = from.x < to.x ? [from.x + from.w, to.x] : [to.x + to.w, from.x]
    if (clear(a, b, x => blocked(x, y))) return true
  }
  return false
}
