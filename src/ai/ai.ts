import { BOARD, DIE_SIDES, EXPANSION, MAX_HAND, MELEE_DAMAGE, MOVE_COST, DIG_COST } from '../engine/constants'
import { cardOf, getCard } from '../engine/cards'
import { covers, deploySquares, distance, fits, flood, occupied, sectionRect, square, targetRect } from '../engine/board'
import {
  MELEE, getMount, legalActions, mountRect, opponent, remaining, scrapperDurability, sectionSpec, targets, viewFor,
} from '../engine/rules'
import { income } from '../engine/setup'
import type { Action, Effect, GameState, Pos, Rect, Scrapper, Target, Worker } from '../engine/types'

/** Actions scoring below this are not worth it; the computer passes instead. */
const THRESHOLD = 10
const HAND_LIMIT = { generator: 2, torso: 2, legs: 2, weapon: 2, event: 3, scrap: 0 }

/** Picks an action for the current player, using only what that player can see. */
export function chooseAction(state: GameState): Action {
  const s = viewFor(state, state.current)
  const legal = legalActions(s)
  const score = scorer(s, legal)
  let best = legal[0], top = s.phase === 'dig' ? -Infinity : THRESHOLD
  for (const a of legal) {
    if (a.type === 'pass') continue
    const v = score(a)
    if (v > top) { top = v; best = a }
  }
  return best
}

const odds = new Map<number, number[]>()
/** Chance of each total when rolling n dice. */
function totals(n: number): number[] {
  if (!odds.has(n)) {
    let p = [1]
    for (let i = 0; i < n; i++) {
      const q = new Array(p.length + DIE_SIDES).fill(0)
      p.forEach((v, t) => { for (let d = 1; d <= DIE_SIDES; d++) q[t + d] += v / DIE_SIDES })
      p = q
    }
    odds.set(n, p)
  }
  return odds.get(n)!
}

function scorer(s: GameState, legal: Action[]): (a: Action) => number {
  const meIndex = s.current, foeIndex = opponent(s, meIndex)
  const me = s.players[meIndex], foe = s.players[foeIndex]
  const power = income(me)
  const openSlots = me.sections.reduce((n, x) => n + sectionSpec(x.id).generatorSlots - x.generators.length, 0)
  const digs = s.log.filter(l => l.round === s.round && l.player === meIndex && l.text.startsWith('dug')).length
  const heapGrid = occupied(s, { units: false })

  /** How much an attack is worth, given the chance of each damage total. */
  const hitValue = (t: Target, chances: number[]) => {
    const left = remaining(foe, t)
    let share = 0, kill = 0
    chances.forEach((p, dmg) => { share += p * Math.min(dmg, left) / left; if (dmg >= left) kill += p })
    if (t.kind === 'worker') return kill * 3 - 6
    if (t.kind === 'section') {
      const full = sectionSpec(t.id).durability
      return t.id === 'main' ? (share * left / full) * 60 + kill * 1000 : share * 14 + kill * 8
    }
    const c = foe.scrappers.find(x => x.bay === t.bay)!
    const worth = 14 + scrapperDurability(c) + (c.weapon ? cardOf(c.weapon.card, 'weapon').dice * 4 : 0)
    return share * worth * 0.6 + kill * worth * 0.6
  }
  const attackValue = (a: Extract<Action, { type: 'attack' }>) => {
    if (a.melee) {
      const chances = new Array(MELEE_DAMAGE + 1).fill(0)
      chances[MELEE_DAMAGE] = 1
      return 30 + hitValue(a.target, chances) - 1
    }
    const w = cardOf(getMount(me, a.source)!.card, 'weapon')
    return 30 + hitValue(a.target, totals(w.dice + me.extraDice)) - w.energyCost
  }

  /** Enemy scrappers close enough to my garage to worry about. */
  const threats = foe.scrappers.filter(c => c.pos && me.sections.some(x => distance(square(c.pos!, 2), sectionRect(meIndex, x.id)) <= 5))

  // Steps from each square to somewhere this scrapper can hit its goal.
  const fields = new Map<number, Int16Array>()
  const field = (c: Scrapper): Int16Array => {
    let f = fields.get(c.bay)
    if (f) return f
    const weapon = c.weapon && cardOf(c.weapon.card, 'weapon')
    const reach = weapon && weapon.energyCost <= power ? weapon : MELEE
    const defending = threats.length > 0 && (!c.pos || distance(square(c.pos, 2), sectionRect(meIndex, 'main')) <= 6)
    const goals: Rect[] = defending ? threats.map(t => square(t.pos!, 2)) : [sectionRect(foeIndex, 'main')]
    const build = (grid: Uint8Array) => {
      const starts: Pos[] = []
      for (let y = 0; y < BOARD - 1; y++) for (let x = 0; x < BOARD - 1; x++)
        if (fits(grid, x, y, 2) && goals.some(g => covers(reach, square({ x, y }, 2), g, heapGrid))) starts.push({ x, y })
      return flood(grid, starts, 2)
    }
    // Go around units where there is a way, otherwise head up to whatever is in the way.
    f = build(occupied(s, { except: c.pos }))
    const from = c.pos ? [c.pos] : deploySquares(s, meIndex, 2)
    if (from.every(p => f![p.y * BOARD + p.x] < 0)) f = build(heapGrid)
    fields.set(c.bay, f)
    return f
  }

  // A nearly empty heap mostly returns the same cards, so prefer a fuller one if there is any.
  const minCards = s.heaps.some(h => h.cards.length > 6) ? 7 : 1
  /** Whether a worker standing here would have a heap worth digging in that it has not dug in this round. */
  const canDig = (w: Worker, p: Pos) => s.heaps.some((h, i) =>
    h.cards.length >= minCards && !w.dug.includes(i) && distance(square(p, 1), square(h, 2)) === 1)
  const heapFields = new Map<number, Int16Array>()
  /** Steps from a square to the nearest place this worker can dig. */
  const toHeap = (w: Worker, p: Pos) => {
    let f = heapFields.get(w.id)
    if (!f) {
      const starts: Pos[] = []
      for (let y = 0; y < BOARD; y++) for (let x = 0; x < BOARD; x++) if (fits(heapGrid, x, y, 1) && canDig(w, { x, y })) starts.push({ x, y })
      heapFields.set(w.id, f = flood(heapGrid, starts, 1))
    }
    return f[p.y * BOARD + p.x]
  }

  const effectKeep = (e: Effect) => {
    switch (e.type) {
      case 'gainScrap': return e.amount
      case 'damage': return 2 + e.amount * 1.4
      case 'gainEnergy': return e.amount
      case 'repair': return 2 + e.amount * 0.5
      case 'draw': return 3
      default: return 4
    }
  }
  /** Scrap matters less the more of it I have. */
  const scrapWorth = me.scrap < 15 ? 1.6 : me.scrap < 35 ? 0.9 : 0.2
  /** Rough worth, in scrap, of having a card in hand. */
  const keep = (id: string): number => {
    const c = getCard(id)
    switch (c.type) {
      case 'scrap': return c.recycle * scrapWorth
      case 'generator': return openSlots ? 7 + c.energy * 2 - c.cost : c.recycle
      case 'torso': return 5 + c.durability * 0.5
      case 'legs': return 5 + c.durability * 0.5 + (c.move - 1) * 3
      case 'weapon': return 5 + c.dice * 1.5 + c.range * 0.3 - Math.max(0, c.energyCost - power) * 2
      case 'event': return c.effects.reduce((n, e) => n + effectKeep(e), 0) - c.scrapCost
    }
  }
  const count = (type: string) => me.hand.filter(id => getCard(id).type === type).length

  const bestShot = Math.max(-Infinity, ...legal.map(a => (a.type === 'attack' && !a.melee && a.target.kind !== 'worker' ? attackValue(a) : -Infinity)))
  /** Whether an enemy weapon could hit something that matters right now. */
  const dangerous = (m: Parameters<typeof mountRect>[2]) => {
    const from = mountRect(s, foeIndex, m), mount = getMount(foe, m)!
    if (!from || mount.disabledUntil >= s.round) return false
    const grid = occupied(s)
    return targets(me).some(t => t.kind !== 'worker' && covers(cardOf(mount.card, 'weapon'), from, targetRect(s, meIndex, t)!, grid))
  }

  const eventValue = (e: Effect, a: Extract<Action, { type: 'event' }>): number => {
    const t = a.target
    switch (e.type) {
      case 'gainScrap': return 52
      case 'stealScrap': return 44
      case 'draw': return 0
      case 'gainEnergy': return me.energy <= 1 && me.scrappers.some(c => c.pos) ? 46 : -100
      case 'damage': {
        const chances = new Array(e.amount + 1).fill(0)
        chances[e.amount] = 1
        return t && t.kind !== 'mount' && t.kind !== 'heap' && t.kind !== 'worker' ? 28 + hitValue(t, chances) : -100
      }
      case 'repair': {
        const damage = t?.kind === 'section' ? me.sections.find(x => x.id === t.id)!.damage
          : t?.kind === 'scrapper' ? me.scrappers.find(c => c.bay === t.bay)!.damage : 0
        return damage >= e.amount * 0.75 ? 42 + (t?.kind === 'section' && t.id === 'main' ? 6 : 0) : -100
      }
      case 'extraMove': return me.energy > 2 && me.scrappers.some(c => c.pos && field(c)[c.pos.y * BOARD + c.pos.x] > 2) ? 43 : -100
      case 'extraDice': return bestShot > 40 && me.energy > 3 ? bestShot + 1 : -100
      case 'disable': return t?.kind === 'mount' && dangerous(t.mount) ? 46 : -100
    }
  }

  /** Breaks ties towards the enemy, so neither side of the board plays differently. */
  const forward = (p: Pos) => (meIndex === 0 ? BOARD - p.y : p.y) * 0.001

  return a => {
    switch (a.type) {
      case 'pass': return 0
      case 'choose': {
        const id = s.pending!.cards[a.index], type = getCard(id).type
        const spare = type !== 'scrap' && count(type) >= HAND_LIMIT[type]
        return (spare ? Math.min(keep(id), getCard(id).recycle * scrapWorth + 1) : keep(id))
      }
      case 'recycle': {
        const c = getCard(a.card)
        const surplus = count(c.type) > HAND_LIMIT[c.type]
          && me.hand.every(id => getCard(id).type !== c.type || keep(id) >= keep(a.card))
        const useless = c.type === 'generator' && !openSlots && me.sections.length === 3
        if (surplus || useless) return 200
        // A full hand stops digging, so make room by giving up the worst card.
        if (me.hand.length >= MAX_HAND && me.energy >= DIG_COST) return 40 - keep(a.card) * 0.1
        // With nothing left to dig up, turn the hand into scrap for rebuilding, worst cards first.
        const broke = s.heaps.every(h => !h.cards.length) && (me.scrap < 10 || !me.scrappers.length)
        return broke ? 20 - keep(a.card) * 0.1 : -1
      }
      case 'generator': {
        const saving = power >= 8 && me.scrappers.length < 2 && me.scrap < 13
        const g = cardOf(a.card, 'generator')
        return saving ? 0 : 58 + 4 * g.energy - 3 * g.cost - 4 * power
      }
      case 'expand': {
        const useful = !openSlots || me.scrappers.length >= 2
        return useful && me.scrap >= EXPANSION.cost + 7 ? 34 : 0
      }
      case 'build': {
        const t = cardOf(a.torso, 'torso'), l = cardOf(a.legs, 'legs')
        return 42 + (t.durability + l.durability) * 1.5 + (l.move - 1) * 4 - (t.cost + l.cost) * 0.5 + (me.scrappers.length ? 0 : 6)
      }
      case 'attach': {
        const w = cardOf(a.card, 'weapon'), { to } = a
        const value = w.dice * 3 + w.range - Math.max(0, w.energyCost - power) * 10
        if (to.kind === 'scrapper') return 48 + value + (me.scrappers.find(c => c.bay === to.bay)!.pos ? 2 : 0)
        const spare = me.scrappers.length > 0 && me.scrappers.every(c => c.weapon)
        return to.id === 'main' && spare && (threats.length || me.scrap > 15) ? 26 + value * 0.5 : 0
      }
      case 'attack': return attackValue(a)
      case 'event': return cardOf(a.card, 'event').effects.reduce((n, e) => n + eventValue(e, a), 0)
      case 'dig': return (me.scrap > 40 && me.hand.length > 5 ? 20 : 41) - digs * 6
      case 'move': {
        const { unit, to } = a
        if (unit.kind === 'worker') {
          const w = me.workers.find(x => x.id === unit.id)!
          // Moving only pays if there is energy left to dig afterwards.
          if (me.energy < MOVE_COST + DIG_COST || (w.pos && canDig(w, w.pos))) return 0
          const d = toHeap(w, to), before = w.pos ? toHeap(w, w.pos) : Infinity
          return d >= 0 && (d < before || before < 0) ? 42 - d * 2 - digs * 6 + forward(to) : 0
        }
        const c = me.scrappers.find(x => x.bay === unit.bay)!
        const f = field(c), d = f[to.y * BOARD + to.x]
        if (d < 0) return 0
        if (!c.pos) return 36 - d * 0.2 + forward(to)
        const before = f[c.pos.y * BOARD + c.pos.x]
        return before > d ? 32 + (before - d) + forward(to) : 0
      }
    }
  }
}
