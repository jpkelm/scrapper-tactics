import { covers } from '../engine/board'
import { cardOf, getCard } from '../engine/cards'
import { BOARD } from '../engine/constants'
import type { Card, WeaponCard } from '../engine/types'

export const esc = (s: string) => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)
export const SCRAP = '<span class="res scrap" title="Scrap">⚙</span>'
export const ENERGY = '<span class="res energy" title="Energy">⚡</span>'

export function firing(w: WeaponCard): string {
  const reach = w.minRange > 1 ? `${w.minRange}-${w.range}` : `${w.range}`
  return `${{ line: 'Line', radius: 'Radius', arc: 'Arc' }[w.pattern]} ${reach}`
}
const PATTERN_HELP = {
  line: 'straight lines only, stopped by anything in the way',
  radius: 'any direction, over obstacles',
  arc: 'any direction, over obstacles, but not up close',
}
/** A weapon's dice, such as "4d6". */
export const damageDice = (w: WeaponCard) => `${w.dice}d${w.die}`
export function stats(c: Card): string {
  switch (c.type) {
    case 'generator': return `+${c.energy}${ENERGY} each round`
    case 'torso': return `${c.durability} durability`
    case 'legs': return `${c.durability} durability, move ${c.move}`
    case 'weapon': return `${damageDice(c)}, ${firing(c)}, ${c.energyCost}${ENERGY} to fire`
    default: return ''
  }
}
const OPEN_GROUND = new Uint8Array(BOARD * BOARD)
/** Squares a scrapper's weapon can hit on open ground, on a grid just big enough to hold them. */
export function patternCells(w: WeaponCard): { size: number; hits: { x: number; y: number }[] } {
  const size = w.range * 2 + 2, hits = []
  const scrapper = { x: w.range, y: w.range, w: 2, h: 2 }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++)
    if (covers(w, scrapper, { x, y, w: 1, h: 1 }, OPEN_GROUND)) hits.push({ x, y })
  return { size, hits }
}

const drawn = new Map<string, string>()
/** Small picture of a weapon's firing area, with the scrapper in the middle. */
export function patternPicture(w: WeaponCard): string {
  let svg = drawn.get(w.id)
  if (!svg) {
    const { size, hits } = patternCells(w)
    const cell = (x: number, y: number, n = 1) => `M${x + 0.07} ${y + 0.07}h${n - 0.14}v${n - 0.14}h${0.14 - n}z`
    const all = Array.from({ length: size * size }, (_, i) => cell(i % size, Math.floor(i / size))).join('')
    svg = `<span class="pattern" title="${PATTERN_HELP[w.pattern]}. The pale square is your scrapper."><svg viewBox="0 0 ${size} ${size}" role="img" aria-label="${firing(w)}: ${PATTERN_HELP[w.pattern]}"><path class="empty" d="${all}"/><path class="hit" d="${hits.map(h => cell(h.x, h.y)).join('')}"/><path class="self" d="${cell(w.range, w.range, 2)}"/></svg><small>${firing(w)}</small></span>`
    drawn.set(w.id, svg)
  }
  return svg
}

export function cost(c: Card): string {
  if (c.type === 'scrap') return ''
  if (c.type !== 'event') return `${c.cost}${SCRAP}`
  return [c.scrapCost ? `${c.scrapCost}${SCRAP}` : '', c.energyCost ? `${c.energyCost}${ENERGY}` : ''].filter(Boolean).join(' ') || 'Free'
}
export function weaponLine(id: string): string {
  const w = cardOf(id, 'weapon')
  return `${esc(w.name)}: ${stats(w)} (${PATTERN_HELP[w.pattern]})`
}
export const name = (id: string) => esc(getCard(id).name)
/** For title attributes, where markup cannot be used. */
export const plain = (html: string) => html.replace(/<[^>]*>/g, '')

/** How much durability is left, as a bar. */
export const bar = (left: number, full: number) =>
  `<span class="bar" title="${left} of ${full} durability left"><i style="width:${(100 * left) / full}%"></i><b>${left}/${full}</b></span>`

/** A card, as a button or another kind of element. */
export function cardTile(id: string, attrs: string, extra = '', tag = 'button'): string {
  const c = getCard(id)
  return `<${tag} class="card ${c.type}${extra}" ${attrs}><span class="top"><small>${c.type}</small><span>${cost(c)}</span></span>
    <strong>${esc(c.name)}</strong><span class="stats">${c.type === 'weapon' ? `${damageDice(c)}, ${c.energyCost}${ENERGY} to fire</span>${patternPicture(c)}` : `${stats(c)}</span>`}<span class="text" title="${esc(c.text)}">${esc(c.text)}</span><small class="rec">Recycle ${c.recycle}${SCRAP}</small></${tag}>`
}
