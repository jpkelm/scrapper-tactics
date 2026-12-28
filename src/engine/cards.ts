import deckJson from '../../data/cards.json'
import stockJson from '../../data/stock.json'
import { DICE } from './constants'
import type { Card, CardType, Effect, WeaponCard } from './types'

const NUMBERS: Record<CardType, string[]> = {
  generator: ['cost', 'energy'],
  torso: ['cost', 'durability'],
  legs: ['cost', 'durability', 'move'],
  weapon: ['cost', 'energyCost', 'dice', 'minRange', 'range'],
  event: ['scrapCost', 'energyCost'],
  scrap: [],
}
const POSITIVE = new Set(['energy', 'durability', 'move', 'dice', 'minRange', 'range'])
const EFFECTS = ['gainScrap', 'gainEnergy', 'damage', 'repair', 'extraMove', 'extraDice', 'stealScrap', 'draw', 'disable']
const TARGETED = ['damage', 'repair', 'disable', 'draw']

export const averageDamage = (w: WeaponCard) => (w.dice * (w.die + 1)) / 2
export const needsTarget = (e: Effect) => TARGETED.includes(e.type)

/** Checks raw JSON and returns it as cards. Throws naming the bad card and field. */
export function validateCards(raw: unknown, source = 'cards'): Card[] {
  if (!Array.isArray(raw)) throw new Error(`${source}: expected a list of cards`)
  const seen = new Set<string>()
  raw.forEach((c, i) => {
    const label = `${source}: card ${typeof c?.id === 'string' ? `"${c.id}"` : `#${i + 1}`}`
    const fail = (field: string, why: string): never => { throw new Error(`${label}, field "${field}": ${why}`) }
    const int = (obj: any, field: string, min: number, name = field) => {
      if (!Number.isInteger(obj[field]) || obj[field] < min) fail(name, `must be a whole number of at least ${min}`)
    }
    if (typeof c !== 'object' || c === null) throw new Error(`${label}: must be an object`)
    for (const f of ['id', 'name', 'text']) if (typeof c[f] !== 'string' || !c[f]) fail(f, 'must be non-empty text')
    if (seen.has(c.id)) fail('id', 'is used by more than one card')
    seen.add(c.id)
    if (!Object.hasOwn(NUMBERS, c.type)) fail('type', `must be one of ${Object.keys(NUMBERS).join(', ')}`)
    int(c, 'recycle', 0)
    for (const f of NUMBERS[c.type as CardType]) int(c, f, POSITIVE.has(f) ? 1 : 0)
    if (c.type === 'weapon') {
      if (!['line', 'radius', 'arc'].includes(c.pattern)) fail('pattern', 'must be line, radius or arc')
      if (!DICE.includes(c.die)) fail('die', `must be one of ${DICE.join(', ')}`)
      if (c.minRange > c.range) fail('minRange', 'must not exceed range')
    }
    if (c.type === 'event') {
      if (!Array.isArray(c.effects) || !c.effects.length) fail('effects', 'must be a non-empty list')
      c.effects.forEach((e: any, j: number) => {
        if (!EFFECTS.includes(e?.type)) fail(`effects[${j}].type`, `must be one of ${EFFECTS.join(', ')}`)
        const f = e.type === 'disable' ? 'rounds' : 'amount'
        int(e, f, 1, `effects[${j}].${f}`)
      })
      if (c.effects.filter(needsTarget).length > 1) fail('effects', `may include only one of ${TARGETED.join(', ')}`)
    }
  })
  return raw as Card[]
}

export const DECK = validateCards(deckJson, 'cards.json')
export const STOCK = validateCards(stockJson, 'stock.json')
const byId = new Map<string, Card>()
for (const c of [...DECK, ...STOCK]) {
  if (byId.has(c.id)) throw new Error(`Card id "${c.id}" is in both cards.json and stock.json`)
  byId.set(c.id, c)
}

export function getCard(id: string): Card {
  const c = byId.get(id)
  if (!c) throw new Error(`Unknown card "${id}"`)
  return c
}
export function cardOf<T extends CardType>(id: string, type: T): Extract<Card, { type: T }> {
  const c = getCard(id)
  if (c.type !== type) throw new Error(`Card "${id}" is not a ${type}`)
  return c as Extract<Card, { type: T }>
}
