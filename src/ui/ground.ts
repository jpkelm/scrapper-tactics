/** Draws the junkyard floor as one picture under the squares: bumpy dirt, pebbles and lost bolts. */
import { BOARD } from '../engine/constants'

const SQUARE = 100, SIZE = BOARD * SQUARE

/** Repeatable scatter, so that the ground looks the same every time. */
function scatter(seed: number) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647
}

function picture(): string {
  const next = scatter(4127), at = () => [next() * SIZE, next() * SIZE].map(Math.round)
  const pebbles = Array.from({ length: 150 }, () => {
    const [x, y] = at(), r = 3 + next() ** 3 * 11, turn = Math.round(next() * 180), shade = 34 + Math.round(next() * 16)
    return `<g transform="translate(${x} ${y}) rotate(${turn})"><ellipse cx="1.5" cy="2.5" rx="${r.toFixed(1)}" ry="${(r * 0.75).toFixed(1)}" fill="#000" opacity=".35"/><ellipse rx="${r.toFixed(1)}" ry="${(r * 0.72).toFixed(1)}" fill="hsl(34 14% ${shade}%)"/></g>`
  }).join('')
  const bolts = Array.from({ length: 16 }, () => {
    const [x, y] = at()
    return `<g transform="translate(${x} ${y}) rotate(${Math.round(next() * 360)})" opacity=".6"><path d="M-6 -5l6 -3 6 3v8l-6 3 -6 -3z" fill="#7a5a44"/><rect x="-2.5" y="5" width="5" height="13" fill="#6b625a"/></g>`
  }).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}">
    <filter id="dirt" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".022" numOctaves="5" seed="8"/><feDiffuseLighting surfaceScale="5" lighting-color="#74603f"><feDistantLight azimuth="235" elevation="52"/></feDiffuseLighting></filter>
    <filter id="patches" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".0045" numOctaves="3" seed="21"/><feColorMatrix values="0 0 0 0 .11 0 0 0 0 .07 0 0 0 0 .03 2.6 0 0 0 -1.05"/></filter>
    <rect width="100%" height="100%" filter="url(#dirt)"/><rect width="100%" height="100%" filter="url(#patches)" opacity=".75"/>
    ${pebbles}${bolts}</svg>`
}

/** Makes the picture available to the stylesheet. */
export function layGround() {
  document.documentElement.style.setProperty('--ground', `url("data:image/svg+xml,${encodeURIComponent(picture())}")`)
}
