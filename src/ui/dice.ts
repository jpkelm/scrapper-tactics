/** Draws and rolls dice of 4, 6, 10 and 12 sides in 3D. */
type Vec = [number, number, number]
type Matrix = [Vec, Vec, Vec]
interface Face { points: Vec[]; middle: Vec; right: Vec; up: Vec; out: Vec }

const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const scale = (a: Vec, n: number): Vec => [a[0] * n, a[1] * n, a[2] * n]
const minus = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const unit = (a: Vec) => scale(a, 1 / Math.hypot(...a))
const turn = (m: Matrix, v: Vec): Vec => [dot(m[0], v), dot(m[1], v), dot(m[2], v)]
const join = (a: Matrix, b: Matrix): Matrix => {
  const column = (i: number): Vec => [b[0][i], b[1][i], b[2][i]]
  return a.map(row => [dot(row, column(0)), dot(row, column(1)), dot(row, column(2))]) as Matrix
}
function rotation([x, y, z]: Vec, angle: number): Matrix {
  const c = Math.cos(angle), s = Math.sin(angle), k = 1 - c
  return [[c + x * x * k, x * y * k - z * s, x * z * k + y * s], [y * x * k + z * s, c + y * y * k, y * z * k - x * s], [z * x * k - y * s, z * y * k + x * s, c + z * z * k]]
}

/** A side of a die from its corners. Its number stands upright towards the first corner. */
function side(corners: Vec[], outwards: Vec): Face {
  const middle = scale(corners.reduce((a, b): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], [0, 0, 0]), 1 / corners.length)
  let out = unit(cross(minus(corners[1], corners[0]), minus(corners[2], corners[0])))
  if (dot(out, outwards) < 0) out = scale(out, -1)
  const up = unit(minus(corners[0], middle)), right = cross(up, out)
  const angle = (p: Vec) => Math.atan2(dot(minus(p, middle), up), dot(minus(p, middle), right))
  return { points: [...corners].sort((a, b) => angle(a) - angle(b)), middle, right, up, out }
}
/** The sides of a solid, given its corners and which way each side points. */
const solid = (corners: Vec[], directions: Vec[]) => directions.map(d => {
  const far = Math.max(...corners.map(c => dot(c, d)))
  return side(corners.filter(c => dot(c, d) > far - 1e-6), d)
})

const both = [1, -1]
/** The three ways to rotate which axis is which. */
const cycle = ([a, b, c]: Vec): Vec[] => [[a, b, c], [c, a, b], [b, c, a]]
const every = (a: number, b: number) => both.flatMap(i => both.flatMap(j => cycle([0, a * i, b * j])))

function tetrahedron() {
  const corners = ([[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]] as Vec[]).map(c => scale(c, 0.72))
  return solid(corners, corners.map(c => scale(c, -1)))
}
function dodecahedron() {
  const g = (1 + Math.sqrt(5)) / 2
  const cube = both.flatMap(x => both.flatMap(y => both.map((z): Vec => [x, y, z])))
  return solid([...cube, ...every(1 / g, g)].map(c => scale(c, 0.6)), every(g, 1))
}
function tenSided() {
  // Ten kites between two tips; this is the height of the zigzag middle that keeps them flat.
  const tip = 1.1, c36 = Math.cos(Math.PI / 5), wave = tip * (1 - c36) / (1 + c36)
  const rim = Array.from({ length: 10 }, (_, i): Vec => [Math.cos(i * Math.PI / 5), Math.sin(i * Math.PI / 5), i % 2 ? -wave : wave])
  return rim.map((p, i) => side([[0, 0, i % 2 ? tip : -tip], rim[(i + 9) % 10], p, rim[(i + 1) % 10]], p))
}
const SOLIDS: Record<number, Face[]> = { 4: tetrahedron(), 10: tenSided(), 12: dodecahedron() }
const NUMBER_SIZE: Record<number, number> = { 4: 0.62, 10: 0.5, 12: 0.52 }

/** The visible sides of a die in some position, as SVG. The middle of the picture is the middle of the die. */
function draw(sides: number, at: Matrix): string {
  return SOLIDS[sides].map((f, i) => {
    const out = turn(at, f.out)
    if (out[2] < 0.02) return ''
    const light = Math.max(0, dot(out, unit([-0.4, 0.7, 1])))
    const m = turn(at, f.middle), r = turn(at, f.right), u = turn(at, f.up)
    const path = f.points.map(p => turn(at, p)).map(p => `${p[0].toFixed(3)} ${(-p[1]).toFixed(3)}`).join('L')
    return `<path d="M${path}Z" fill="hsl(43 ${45 + light * 15}% ${48 + light * 43}%)"/><text transform="matrix(${[r[0], -r[1], -u[0], u[1], m[0], -m[1]].map(n => n.toFixed(3)).join()})" font-size="${NUMBER_SIZE[sides]}">${i + 1}</text>`
  }).join('')
}

// How far to turn a six-sided die so that each face ends up in front.
const TURN: Record<number, [number, number]> = { 1: [0, 0], 2: [-90, 0], 3: [0, -90], 4: [0, 90], 5: [90, 0], 6: [0, 180] }
const PIPS: Record<number, number[]> = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] }
const face = (n: number) => `<div class="face f${n}">${Array.from({ length: 9 }, (_, i) => `<i${PIPS[n].includes(i) ? ' class="pip"' : ''}></i>`).join('')}</div>`

export const dieMarkup = (sides: number) => `<div class="die">${sides === 6
  ? `<div class="cube">${[1, 2, 3, 4, 5, 6].map(face).join('')}</div>` : '<svg class="solid" viewBox="-0.98 -0.98 1.96 1.96" aria-hidden="true"></svg>'}</div>`

/** Throws a die so that it stops on `value` after `ms`, or shows the result at once if `ms` is 0. */
export function rollDie(die: Element, sides: number, value: number, ms: number, index: number) {
  const way = index % 2 ? 1 : -1
  if (sides === 6) {
    const cube = die.querySelector<HTMLElement>('.cube')!
    const [x, y] = TURN[value], end = `rotateX(${x}deg) rotateY(${y}deg)`
    cube.style.transform = end
    if (ms) cube.animate([{ transform: `rotateX(${x + 720 + index * 90}deg) rotateY(${y + way * 630}deg)` }, { transform: end }], { duration: ms, easing: 'cubic-bezier(.15,.6,.3,1)' })
  } else {
    const svg = die.querySelector('svg')!, f = SOLIDS[sides][value - 1]
    // Rests with the result facing the viewer, tipped a little so that it still looks solid.
    const rest = join(rotation(unit([1, 0.6 * way, 0]), 0.2), [f.right, f.up, f.out])
    const axis = unit([0.8, 0.6 * way, 0.35]), start = performance.now()
    const frame = (now: number) => {
      const t = ms ? Math.min(1, Math.max(0, now - start) / ms) : 1
      svg.innerHTML = draw(sides, join(rotation(axis, (1 - t) ** 3 * (13 + index)), rest))
      if (t < 1 && svg.isConnected) requestAnimationFrame(frame)
    }
    frame(start)
  }
  if (ms) die.animate([
    { transform: `translate(${way * -160}px, -220px)` }, { transform: 'translate(0, 0)', offset: 0.45 },
    { transform: 'translate(0, -46px)', offset: 0.65 }, { transform: 'translate(0, 0)', offset: 0.85 }, { transform: 'none' },
  ], { duration: ms, easing: 'ease-in-out' })
}
