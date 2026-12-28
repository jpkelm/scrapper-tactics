/** The four player colors, and which two are playing. */
export type Color = 'red' | 'blue' | 'green' | 'yellow'
export const PAINT: Record<Color, string> = { red: '#e2604c', blue: '#5a9be6', green: '#62b152', yellow: '#dfae1c' }
export const COLORS = Object.keys(PAINT) as Color[]

/** Two different colors for a game: yours, then the computer's. The same seed always gives the same two. */
export function teamsFor(seed: number): [Color, Color] {
  // Scrambled, so that neighbouring seeds do not look alike.
  let n = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b)
  n = Math.imul(n ^ (n >>> 13), 0xc2b2ae35)
  n = (n ^ (n >>> 16)) >>> 0
  const mine = n % COLORS.length, others = COLORS.filter((_, i) => i !== mine)
  return [COLORS[mine], others[Math.floor(n / COLORS.length) % others.length]]
}

let teams: [Color, Color] = ['blue', 'red']
export const team = (player: number): Color => teams[player]
/** Paints the page for a new game. */
export function setTeams(seed: number) {
  teams = teamsFor(seed)
  document.documentElement.style.setProperty('--you', PAINT[teams[0]])
  document.documentElement.style.setProperty('--cpu', PAINT[teams[1]])
}
