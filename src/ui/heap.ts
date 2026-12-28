/** Draws scrap heaps: a mound of junk that shrinks as its cards are dug out. */
const STEEL = '#8b8f8f', IRON = '#5a5d5d', RUST = '#8a5f45', DEEP_RUST = '#694632', TAN = '#a89a80', BRASS = '#a08a58', TEAL = '#61716a', RED = '#7f5147', RUBBER = '#29282b'
/** Paint for the big pieces, so that neighbouring heaps do not look the same. */
const PAINT = [[TEAL, RUST, BRASS], [RED, TEAL, TAN], [BRASS, IRON, RUST], [RUST, BRASS, TEAL], [TAN, RED, STEEL]]

const gear = (x: number, y: number, r: number, color: string) => `<g transform="translate(${x} ${y})" fill="${color}">${[0, 45, 90, 135].map(a =>
  `<rect x="${-r - 1.4}" y="-1.3" width="${2 * r + 2.8}" height="2.6" rx=".7" transform="rotate(${a})"/>`).join('')}<circle r="${r}"/><circle r="${r * 0.42}" fill="#2a241d"/></g>`
const tire = (x: number, y: number, r: number) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${RUBBER}"/><circle cx="${x}" cy="${y}" r="${r * 0.72}" fill="none" stroke="#47454a" stroke-width=".8"/><circle cx="${x}" cy="${y}" r="${r * 0.48}" fill="${STEEL}"/><circle cx="${x}" cy="${y}" r="${r * 0.17}" fill="${IRON}"/>`

/** The pieces from back to front, each with how full the heap must be to still have it. */
const pieces = ([a, b, c]: string[]): [number, string][] => [
  [0.8, `<g transform="rotate(24 24 12)"><rect x="22" y="1.5" width="4.4" height="22" rx="1" fill="${STEEL}"/><path d="M22.8 5l2.8 3-2.8 3 2.8 3-2.8 3" fill="none" stroke="${IRON}" stroke-width=".9"/></g>`],
  [0.7, gear(15.5, 8.5, 4.6, BRASS)],
  [0.55, `<rect x="4" y="13" width="21" height="3.8" rx="1.9" fill="${IRON}" transform="rotate(-36 14 15)"/>`],
  [0.45, `<g transform="rotate(14 27 17)"><rect x="22" y="9.5" width="10" height="15" rx="2.4" fill="${b}"/><path d="M22 13.6h10M22 20.2h10" stroke="#0004" stroke-width="1.2"/><rect x="23.4" y="10.6" width="1.6" height="12.6" rx=".8" fill="#fff3"/></g>`],
  [0.3, `<g transform="rotate(-13 14 20)"><rect x="7.5" y="12.5" width="13" height="14" rx="2" fill="${a}"/><path d="M7.5 17.4h13" stroke="#0004"/><rect x="17.2" y="14" width="1.4" height="2.4" rx=".6" fill="#fff8"/><rect x="17.2" y="19" width="1.4" height="4" rx=".6" fill="#fff8"/></g>`],
  [0, `<path d="M1.5 36.5C2 30 7 27.5 11.5 26.5 15 21.5 24 21 28 25.5 34 26 38.5 30.5 38.5 36.5Z" fill="#5f4c39"/><path d="M6 36.5C8 31.5 13 31 16 29.5 21 27 27 29.5 30 32 32 33.5 33.5 35 34 36.5Z" fill="#4b3c2e"/>`],
  [0.2, `<g transform="rotate(9 11 28)"><path d="M3.5 25.5h13.5a1.5 1.5 0 0 1 1.5 1.5v5.5h-15z" fill="${c}"/><path d="M6.5 25.5v7M10 25.5v7M13.5 25.5v7" stroke="#0003" stroke-width="1.1"/></g>`],
  [0.1, tire(30, 27.5, 6)],
  [0, `${gear(20.5, 31.5, 2.7, STEEL)}<rect x="3" y="33" width="8" height="2.4" rx="1.2" fill="${DEEP_RUST}" transform="rotate(-12 7 34)"/><rect x="24" y="34" width="7" height="2.2" rx="1.1" fill="${TAN}" transform="rotate(8 27 35)"/><circle cx="14.5" cy="34.6" r="1.4" fill="${BRASS}"/><circle cx="35.8" cy="34.8" r="1.2" fill="${STEEL}"/>`],
]

/** A heap started with about 19 cards. Every other one is mirrored. */
export function heapArt(index: number, cards: number): string {
  const full = Math.min(1, cards / 18)
  const junk = pieces(PAINT[index % PAINT.length]).filter(([need]) => full >= need).map(([, svg]) => svg).join('')
  return `<svg viewBox="0 0 40 40" aria-hidden="true"><ellipse cx="20" cy="35.5" rx="19.5" ry="3.6" fill="#0005"/><g${index % 2 ? ' transform="matrix(-1 0 0 1 40 0)"' : ''}>${junk}</g></svg>`
}
