import { newGame } from '../src/engine/setup'
import type { GameState, Pos, Scrapper } from '../src/engine/types'

/** A quiet board with known heaps, rich players and player 0 to act. */
export function blank(): GameState {
  const s = newGame(1)
  const at: Pos[] = [{ x: 0, y: 2 }, { x: 0, y: 5 }, { x: 0, y: 8 }, { x: 10, y: 2 }, { x: 10, y: 8 }]
  s.heaps.forEach((h, i) => Object.assign(h, at[i]))
  s.current = s.starter = 0
  for (const p of s.players) { p.scrap = 50; p.energy = 20; p.hand = [] }
  return s
}
export const scrapper = (bay: number, pos: Pos | null, weapon?: string): Scrapper => ({
  bay, torso: 'stock-torso', legs: 'stock-legs', damage: 0, pos, attacked: false,
  weapon: weapon ? { card: weapon, fired: false, disabledUntil: 0 } : null,
})
