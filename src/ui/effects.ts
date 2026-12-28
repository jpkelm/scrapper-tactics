/** Short animations drawn above the page, so redrawing the page does not cut them off. */
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
const layer = document.createElement('div')
layer.className = 'effects'
document.body.append(layer)

export function clearEffects() { layer.replaceChildren() }

/** Big text across the middle of the screen. */
export function banner(title: string, detail: string, cls: string, ms: number) {
  layer.querySelector('.banner')?.remove()
  const e = document.createElement('div')
  e.className = `banner ${cls}`
  e.setAttribute('role', 'status')
  e.innerHTML = '<strong></strong><span></span>'
  e.children[0].textContent = title
  e.children[1].textContent = detail
  layer.append(e)
  const frames: Keyframe[] = calm()
    ? [{ opacity: 0 }, { opacity: 1, offset: 0.1 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }]
    : [{ opacity: 0, transform: 'scale(1.6)' }, { opacity: 1, transform: 'none', offset: 0.18 }, { opacity: 1, transform: 'none', offset: 0.8 }, { opacity: 0, transform: 'scale(.94)' }]
  e.animate(frames, { duration: ms, easing: 'ease-out' }).onfinish = () => e.remove()
}

/** Flies a gain such as "+3 scrap" from where it came from to its counter, which then pops. */
export function gain(html: string, cls: string, from: DOMRect | undefined, counter: () => Element | null) {
  const to = counter()?.getBoundingClientRect()
  if (!to || calm()) return
  const start = from ?? new DOMRect(to.x, to.y + 46, to.width, to.height)
  const e = document.createElement('div')
  e.className = `gain ${cls}`
  e.innerHTML = html
  layer.append(e)
  const at = (r: DOMRect, scale: number) => `translate(${r.x + r.width / 2}px,${r.y + r.height / 2}px) translate(-50%,-50%) scale(${scale})`
  e.animate([
    { transform: at(start, 0.5), opacity: 0 },
    { transform: at(start, 1.25), opacity: 1, offset: 0.25 },
    { transform: at(start, 1.1), opacity: 1, offset: 0.45 },
    { transform: at(to, 0.8), opacity: 0.9 },
  ], { duration: 850, easing: 'ease-in-out' }).onfinish = () => {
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
