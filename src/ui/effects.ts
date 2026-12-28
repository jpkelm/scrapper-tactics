import { dieMarkup, rollDie } from './dice'

/** Short animations drawn above the page, so redrawing the page does not cut them off. The tutorial draws them `on` its own page. */
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const layer = document.createElement('div')
layer.className = 'effects'
document.body.append(layer)

export function clearEffects() { layer.replaceChildren() }

/** Big text across the middle of the screen. */
export function banner(title: string, detail: string, cls: string, ms: number, on: Element = layer) {
  on.querySelector('.banner')?.remove()
  const e = document.createElement('div')
  e.className = `banner ${cls}`
  e.setAttribute('role', 'status')
  e.innerHTML = '<strong></strong><span></span>'
  e.children[0].textContent = title
  e.children[1].textContent = detail
  on.append(e)
  const frames: Keyframe[] = calm()
    ? [{ opacity: 0 }, { opacity: 1, offset: 0.1 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }]
    : [{ opacity: 0, transform: 'scale(1.6)' }, { opacity: 1, transform: 'none', offset: 0.18 }, { opacity: 1, transform: 'none', offset: 0.8 }, { opacity: 0, transform: 'scale(.94)' }]
  e.animate(frames, { duration: ms, easing: 'ease-out' }).onfinish = () => e.remove()
}

/** Flies a gain such as "+3 scrap" from where it came from to its counter, which then pops. */
export function gain(html: string, cls: string, from: DOMRect | undefined, counter: () => Element | null, on: Element = layer) {
  const to = counter()?.getBoundingClientRect()
  if (!to || calm()) return
  const start = from ?? new DOMRect(to.x, to.y + 46, to.width, to.height)
  const e = document.createElement('div')
  e.className = `gain ${cls}`
  e.innerHTML = html
  on.append(e)
  const at = (r: DOMRect, scale: number) => `translate(${r.x + r.width / 2}px,${r.y + r.height / 2}px) translate(-50%,-50%) scale(${scale})`
  e.animate([
    { transform: at(start, 0.5), opacity: 0 },
    { transform: at(start, 1.25), opacity: 1, offset: 0.25 },
    { transform: at(start, 1.1), opacity: 1, offset: 0.45 },
    { transform: at(to, 0.8), opacity: 0.9 },
  ], { duration: 1200, easing: 'ease-in-out' }).onfinish = () => {
    e.remove()
    // Looked up again, because the page may have been redrawn during the flight.
    counter()?.animate([{ transform: 'none' }, { transform: 'scale(1.35)', color: '#ffd257' }, { transform: 'none' }], { duration: 380, easing: 'ease-out' })
  }
}

/** Marks the player whose turn has just begun. */
export function pulse(el: Element | null, color: string) {
  if (calm()) return
  el?.animate([{ boxShadow: `0 0 0 0 ${color}` }, { boxShadow: `0 0 18px 5px ${color}`, offset: 0.35 }, { boxShadow: `0 0 0 0 transparent` }], { duration: 750, easing: 'ease-out' })
}

const sleep = (ms: number) => new Promise<void>(done => setTimeout(done, ms))

/** A worker digs: it lunges at the heap, which shakes and throws up bits of scrap. Resolves when it is done. */
export async function showDig(worker: Element | null, heap: Element | null, ms: number, on: Element = layer) {
  if (calm() || !worker || !heap) return
  const a = worker.getBoundingClientRect(), b = heap.getBoundingClientRect()
  const x = b.x + b.width / 2, y = b.y + b.height / 2
  const dx = x - a.x - a.width / 2, dy = y - a.y - a.height / 2, far = Math.hypot(dx, dy) || 1
  const reach = a.width * 0.35, strokes = 3
  worker.animate([{ transform: 'none' }, { transform: `translate(${dx / far * reach}px, ${dy / far * reach}px) rotate(${dx < 0 ? -14 : 14}deg)`, offset: 0.45 }, { transform: 'none' }],
    { duration: ms / strokes, iterations: strokes, easing: 'ease-in-out' })
  heap.animate([0, -3, 3, -2, 2, 0].map(n => ({ transform: `translateX(${n}px) rotate(${n * 0.6}deg)` })), { duration: ms / strokes, iterations: strokes })
  // Scrap flies up from the edge the worker is digging at.
  const from = { x: x - dx / far * b.width * 0.4, y: y - dy / far * b.height * 0.4 }
  for (let i = 0; i < 15; i++) {
    const bit = document.createElement('i')
    bit.className = `bit b${i % 4}`
    on.append(bit)
    const side = (Math.random() - 0.5) * b.width * 1.9, rise = b.height * (0.5 + Math.random() * 0.7), spin = (Math.random() - 0.5) * 900
    const at = (h: number, v: number, turn: number, size: number) => `translate(${from.x + h}px, ${from.y + v}px) translate(-50%, -50%) rotate(${turn}deg) scale(${size})`
    bit.animate([
      { transform: at(0, 0, 0, 0.4), opacity: 1, easing: 'cubic-bezier(.2,.7,.5,1)' },
      { transform: at(side * 0.55, -rise, spin * 0.5, 1), opacity: 1, offset: 0.45, easing: 'cubic-bezier(.5,0,.8,.4)' },
      { transform: at(side, b.height * 0.35, spin, 0.8), opacity: 0 },
    ], { duration: ms * 0.62, delay: (i % strokes) * ms / strokes + ms * 0.1, fill: 'backwards' }).onfinish = () => bit.remove()
  }
  await sleep(ms)
}

/**
 * Shows an attack in the middle of the screen: any dice tumble and settle, then the total appears.
 * Resolves when the total appears, so the damage can land at that moment. The total stays up for `hold` more.
 */
export async function showAttack(caption: string, dice: number[], die: number, damage: number, cls: string, rollMs: number, hold: number, on: Element = layer) {
  on.querySelectorAll('.strike, .banner').forEach(x => x.remove())
  const e = document.createElement('div')
  e.className = `strike ${cls}`
  e.innerHTML = `<p></p><div class="dice-tray">${dice.map(() => dieMarkup(die)).join('')}</div><strong role="status"></strong>`
  e.querySelector('p')!.textContent = caption
  on.append(e)
  e.animate([{ opacity: 0 }, { opacity: 1 }], 150)
  e.querySelectorAll('.die').forEach((x, i) => rollDie(x, die, dice[i], calm() ? 0 : rollMs * (0.7 + (0.25 * (i + 1)) / dice.length), i))
  if (dice.length) await sleep(rollMs)
  const total = e.querySelector('strong')!
  total.textContent = `${damage} damage`
  if (!calm()) total.animate([{ transform: 'scale(2)', opacity: 0 }, { transform: 'scale(.92)', opacity: 1, offset: 0.6 }, { transform: 'none' }], { duration: 260, easing: 'ease-out' })
  sleep(hold).then(() => { e.animate([{ opacity: 1 }, { opacity: 0 }], 220).onfinish = () => e.remove() })
}
