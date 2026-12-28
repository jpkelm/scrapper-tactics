import { cardOf, getCard } from '../engine/cards'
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
export function stats(c: Card): string {
  switch (c.type) {
    case 'generator': return `+${c.energy}${ENERGY} each round`
    case 'torso': return `${c.durability} durability`
    case 'legs': return `${c.durability} durability, move ${c.move}`
    case 'weapon': return `${c.dice}d6, ${firing(c)}, ${c.energyCost}${ENERGY} to fire`
    default: return ''
  }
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
