import { chooseAction } from '../ai/ai'
import { cardOf, getCard } from '../engine/cards'
import { BOARD, CHEAT, EXPANSION, GARAGE_DEPTH, MAX_HAND, MELEE_COST, MELEE_DAMAGE, MOVE_COST } from '../engine/constants'
import { sectionRect, movePath, moves } from '../engine/board'
import { applyAction, attackArea, cheat, freeBays, getMount, legalActions, scrapperDurability, sectionSpec, targetName } from '../engine/rules'
import { income, newGame } from '../engine/setup'
import type { Action, EventTarget, GameState, Mount, MountRef, Scrapper, SectionId, Target, UnitRef, LogEntry, Pos } from '../engine/types'
import { buildGarages } from './garage'
import { layGround } from './ground'
import { heapArt } from './heap'
import { mechArt, workerArt } from './robots'
import { splash } from './splash'
import { setTeams, team } from './teams'
import { openTutorial } from './tutorial'
import { banner, clearEffects, gain, pulse, showAttack, showDig } from './effects'
import { ENERGY, SCRAP, bar, cardTile, cost, esc, name, plain, weaponLine, damageDice } from './describe'

const YOU = 0, CPU = 1
const NAMES = ['You', 'Computer']

type Selection =
  | { kind: 'unit'; unit: UnitRef; melee: boolean }
  | { kind: 'mount'; mount: MountRef }
  | { kind: 'card'; id: string }

let root: HTMLElement
/** The game being played. Not set until one is started from the title screen. */
let s: GameState
/** The game named in the page's address when it opened, if any. */
let linked: number | null = null
let sel: Selection | null = null
let dialog: 'build' | 'new' | null = null
let build = { torso: 'stock-torso', legs: 'stock-legs', bay: 0 }
/** The computer waits until this time, so a round banner can be read. */
let pauseUntil = 0
/** The squares a unit is moving through, for the next render to animate. */
let route: { unit: string; path: Pos[] } | null = null
/** True while an attack or a dig is being shown. The page ignores input until it has happened. */
let striking = false
/** A scrapper you clicked to look at without selecting it, such as an enemy. */
let inspect: { player: number; bay: number } | null = null
let fast = false
/** The round you have ended your turn for: you pass by yourself until it is over. */
let endedRound = 0
const ended = () => endedRound === s.round && s.phase !== 'over'
let resultSeen = false
let timer = 0
let legal: Action[] = []
let options = new Map<string, Action>()

const targetKey = (player: number, t: Target) => `${player}:${t.kind}:${t.kind === 'scrapper' ? t.bay : t.id}`
const mountKey = (player: number, m: MountRef) =>
  m.kind === 'scrapper' ? targetKey(player, m) : `${player}:mount:${m.id}:${m.slot}`

/** Which board pieces can be clicked for the current selection, and what each click does. */
function optionsFor(): Map<string, Action> {
  const out = new Map<string, Action>()
  if (!sel || s.current !== YOU || s.phase !== 'action') return out
  const eq = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
  const eventKey = (t: EventTarget | null, card: string) => {
    if (!t) return ''
    if (t.kind === 'heap') return `heap:${t.heap}`
    if (t.kind === 'mount') return mountKey(CPU, t.mount)
    const mine = cardOf(card, 'event').effects.some(e => e.type === 'repair')
    return targetKey(mine ? YOU : CPU, t)
  }
  for (const a of legal) {
    if (sel.kind === 'unit') {
      if (a.type === 'move' && eq(a.unit, sel.unit)) out.set(`to:${a.to.x},${a.to.y}`, a)
      if (a.type === 'dig' && sel.unit.kind === 'worker' && a.worker === sel.unit.id) out.set(`heap:${a.heap}`, a)
      if (a.type === 'attack' && eq(a.source, sel.unit) && a.melee === sel.melee) out.set(targetKey(CPU, a.target), a)
    } else if (sel.kind === 'mount') {
      if (a.type === 'attack' && eq(a.source, sel.mount)) out.set(targetKey(CPU, a.target), a)
    } else {
      if (a.type === 'generator' && a.card === sel.id) out.set(`${YOU}:section:${a.section}`, a)
      if (a.type === 'attach' && a.card === sel.id) out.set(targetKey(YOU, a.to), a)
      if (a.type === 'event' && a.card === sel.id) out.set(eventKey(a.target, a.card), a)
    }
  }
  return out
}

/** What an action does as an attack: its dice and damage. Null if it is not one. */
function strikeOf(a: Action, after: GameState): { caption: string; dice: number[]; die: number; damage: number } | null {
  const who = s.current === YOU ? 'You' : 'The computer', whose = s.current === YOU ? "the computer's" : 'your'
  if (a.type === 'attack') {
    const { dice = [], die = 6 } = after.log.slice(s.log.length).find(l => l.dice) ?? {}
    const m = getMount(s.players[s.current], a.source)
    const how = a.melee || !m ? 'with a physical hit' : `with ${getCard(m.card).name} (${dice.length}d${die})`
    return { caption: `${who} attacked ${whose} ${targetName(a.target)} ${how}`, dice, die, damage: a.melee ? MELEE_DAMAGE : dice.reduce((x, y) => x + y, 0) }
  }
  if (a.type === 'event' && a.target && a.target.kind !== 'heap' && a.target.kind !== 'mount') {
    const hit = cardOf(a.card, 'event').effects.find(e => e.type === 'damage')
    if (hit?.type === 'damage') return { caption: `${who} played ${getCard(a.card).name} on ${whose} ${targetName(a.target)}`, dice: [], die: 6, damage: hit.amount }
  }
  return null
}

async function act(a: Action) {
  if (striking) return
  const before = s, after = applyAction(s, a)
  const card = 'card' in a ? root.querySelector(`[data-card="${a.card}"]`)?.getBoundingClientRect() : undefined
  if (a.type === 'dig') {
    striking = root.inert = true
    peek()
    await showDig(root.querySelector(`[data-unit="${s.current}:worker:${a.worker}"]`), root.querySelector(`[data-key="heap:${a.heap}"]`), fast ? 420 : 900)
    striking = root.inert = false
  }
  const strike = strikeOf(a, after)
  if (strike) {
    const hold = fast ? 900 : 2200
    striking = root.inert = true
    peek()
    await showAttack(strike.caption, strike.dice, strike.die, strike.damage, `p${s.current}`, fast ? 500 : 1300, hold)
    // Let the last hit be seen before the result covers it.
    if (after.phase === 'over') await new Promise(done => setTimeout(done, hold))
    striking = root.inert = false
    pauseUntil = performance.now() + hold
  }
  if (a.type === 'move') route = { unit: `${s.current}:${a.unit.kind}:${a.unit.kind === 'worker' ? a.unit.id : a.unit.bay}`, path: movePath(s, s.current, a.unit, a.to) }
  s = after
  // Keep a unit selected while it is still useful, so moving again takes one click.
  if (a.type !== 'move' && a.type !== 'dig') sel = null
  if (a.type === 'pass' || s.phase === 'over') sel = null
  if (inspect && !s.players[inspect.player].scrappers.some(c => c.bay === inspect!.bay)) inspect = null
  dialog = null
  render()
  flash(before)
  celebrate(before, card)
  schedule()
}

function schedule() {
  clearTimeout(timer)
  if (s.phase === 'over') return
  if (s.current === YOU) {
    if (ended() && s.phase === 'action') timer = window.setTimeout(() => act({ type: 'pass' }), Math.max(fast ? 100 : 450, pauseUntil - performance.now()))
    return
  }
  const wait = fast ? 120 : s.phase === 'dig' ? 350 : 900
  timer = window.setTimeout(() => act(chooseAction(s)), Math.max(wait, pauseUntil - performance.now()))
}

function start_(seed: number) {
  s = newGame(seed)
  setTeams(seed)
  sel = null
  endedRound = 0
  inspect = null
  dialog = null
  resultSeen = false
  history.replaceState(null, '', `?seed=${seed}`)
  clearEffects()
  render()
  announceRound()
  schedule()
}
const randomSeed = () => 1 + Math.floor(Math.random() * 999999)

// ---------- drawing ----------

const pick = (key: string) => (options.has(key) ? ' can' : '')

const area = (x: number, y: number, w: number, h = w) =>
  `style="grid-area:${y + GARAGE_DEPTH + 1}/${x + 2}/span ${h}/span ${w}"`

function scrapperTitle(c: Scrapper): string {
  return plain(`Scrapper ${c.bay}: ${name(c.torso)} + ${name(c.legs)}, ${scrapperDurability(c) - c.damage} of ${scrapperDurability(c)} durability, move ${cardOf(c.legs, 'legs').move}. ${c.weapon ? weaponLine(c.weapon.card) + mountNote(c.weapon) : 'No weapon'}`)
}
const mountNote = (m: Mount) => (m.disabledUntil >= s.round ? ' - disabled' : m.fired ? ' - already fired' : '')

/** A label for an enemy garage section that can be hit now: by what is selected, or by any weapon if nothing is. */
function inSights(player: number, id: SectionId): string {
  const a = options.get(`${player}:section:${id}`)
  if (a?.type === 'attack') {
    const m = a.melee ? null : getMount(s.players[YOU], a.source)
    return `<span class="sights">◎ In range<b>${m ? damageDice(cardOf(m.card, 'weapon')) : MELEE_DAMAGE} damage</b></span>`
  }
  if (a?.type === 'event') return '<span class="sights">◎ Target</span>'
  if (sel || player === YOU) return ''
  const by = new Set(legal.flatMap(x => x.type === 'attack' && !x.melee && x.target.kind === 'section' && x.target.id === id
    ? [x.source.kind === 'scrapper' ? `Scrapper ${x.source.bay}` : 'garage weapon'] : []))
  return by.size ? `<span class="sights ready">◎ In range<b>${[...by].join(', ')}</b></span>` : ''
}

/** A button that appears when an empty place in your garage is pointed at, for building there. */
function quick(command: string, label: string, title: string, possible: (a: Action) => boolean): string {
  if (s.phase === 'over') return ''
  const why = s.current !== YOU ? 'Wait for your turn' : legal.some(possible) ? '' : 'Not enough scrap'
  return `<button class="quick" data-do="${command}" title="${why || title}" aria-label="${title}" ${why ? 'disabled' : ''}>${label}</button>`
}

function section(player: number, id: SectionId): string {
  const r = sectionRect(player, id), at = area(r.x, r.y, r.w, r.h)
  const p = s.players[player], sec = p.sections.find(x => x.id === id)
  if (!sec) {
    return s.players[player].lost.includes(id) ? `<div class="lot wreck ${id === 'main' ? 'main' : 'side'}" ${at}><span>Destroyed</span></div>` : `<div class="lot" ${at}>Empty lot${player === YOU && id !== 'main' ? quick(`lot:${id}`, `Expand ${EXPANSION.cost}${SCRAP}`, 'Build an expansion here', a => a.type === 'expand' && a.side === id) : ''}</div>`
  }
  const spec = sectionSpec(id), key = `${player}:section:${id}`
  // While the whole section is something to click, its empty places offer nothing of their own.
  const open = player === YOU && !options.has(key)
  const slots = (n: number, f: (i: number) => string) => Array.from({ length: n }, (_, i) => f(i)).join('')
  const gens = slots(spec.generatorSlots, i => {
    const g = sec.generators[i]
    return g ? `<span class="chip gen" data-energy="${cardOf(g, 'generator').energy}" data-peek-card="${g}" aria-label="${name(g)}: +${cardOf(g, 'generator').energy} energy each round">⚡${cardOf(g, 'generator').energy}</span>` : `<span class="chip none plinth" title="Empty generator slot">⚡${open ? quick(`slot:${id}`, `<span>Connect<br>stock ${cardOf('stock-generator', 'generator').cost}${SCRAP}</span>`, 'Connect a stock generator here', a => a.type === 'generator' && a.card === 'stock-generator' && a.section === id) : ''}</span>`
  })
  const guns = slots(spec.weaponSlots, i => {
    const m = sec.weapons[i]
    if (!m) return '<span class="chip none plate" title="Empty weapon slot">weapon</span>'
    const ref: MountRef = { kind: 'section', id, slot: i }, k = mountKey(player, ref)
    const on = sel?.kind === 'mount' && player === YOU && mountKey(YOU, sel.mount) === k
    return `<button class="chip gun plate${m.fired || m.disabledUntil >= s.round ? ' used' : ''}${pick(k)}${on ? ' on' : ''}" data-key="${k}" data-mount="${player}:${id}:${i}" ${on ? '' : `data-peek-card="${m.card}" data-note="${mountNote(m).replace(' - ', '')}"`} aria-label="${plain(weaponLine(m.card)) + mountNote(m)}">${name(m.card)}</button>`
  })
  const bays = (id === 'main' ? [1, 2] : id === 'left' ? [3] : [4]).map(b => {
    const c = p.scrappers.find(x => x.bay === b)
    if (!c) return `<span class="chip none door" title="Empty scrapper bay ${b}"><b>bay ${b}</b>${open ? quick(`bay:${b}`, `Build ${cheapestBuild()}+${SCRAP}`, `Build a scrapper in bay ${b}`, a => a.type === 'build' && a.bay === b) : ''}</span>`
    if (c.pos) return `<span class="chip out open" data-peek="${player}:${b}">${b} is out</span>`
    const k = targetKey(player, { kind: 'scrapper', bay: b })
    return `<button class="chip parked open${pick(k)}${isSelected(player, { kind: 'scrapper', bay: b })}" data-key="${k}" data-unit="${k}" data-peek="${player}:${b}" aria-label="${scrapperTitle(c)}">${mechArt(team(player), !!c.weapon)}${b}</button>`
  }).join('')
  const sights = inSights(player, id)
  return `<div class="garage ${id === 'main' ? 'main' : 'side'} p${player}${pick(key)}${sights ? ' sighted' : ''}" ${at} data-key="${key}" ${options.has(key) ? `role="button" tabindex="0" aria-label="${NAMES[player]}: ${id} section"` : ''}>
    ${bar(spec.durability - sec.damage, spec.durability)}
    <div class="row">${gens}</div><div class="row">${guns}</div><div class="row">${bays}</div>${sights}</div>`
}

function isSelected(player: number, u: UnitRef): string {
  return player === YOU && sel?.kind === 'unit' && targetKey(YOU, sel.unit) === targetKey(YOU, u) ? ' on' : ''
}

function board(): string {
  let h = `<i class="ground" ${area(0, 0, BOARD)}></i>`
  for (let y = 0; y < BOARD; y++) for (let x = 0; x < BOARD; x++) h += `<i class="cell" ${area(x, y, 1)}></i>`
  // Slides between the two garages as the turn changes.
  if (s.phase !== 'over') h += `<div class="turn p${s.current}" data-unit="turn">${s.current === YOU ? 'Your turn' : "Computer's turn"}</div>`
  for (const player of [CPU, YOU]) for (const id of ['left', 'main', 'right'] as const) h += section(player, id)
  s.heaps.forEach((p, i) => {
    // Cards being looked at still belong to the heap until one is kept.
    const cards = p.cards.length + (s.pending?.heap === i ? s.pending.cards.length : 0)
    h += `<button class="heap${pick(`heap:${i}`)}" ${area(p.x, p.y, 2)} data-key="heap:${i}" title="Scrap heap ${i + 1}, ${cards} cards">${heapArt(i, cards)}<span><b>${cards}</b> <small>heap ${i + 1}</small></span></button>`
  })
  s.players.forEach((p, player) => {
    for (const w of p.workers) if (w.pos) {
      const u: UnitRef = { kind: 'worker', id: w.id }, k = targetKey(player, u)
      h += `<button class="unit worker p${player}${pick(k)}${isSelected(player, u)}" ${area(w.pos.x, w.pos.y, 1)} data-key="${k}" data-unit="${k}" title="${NAMES[player]}: Worker ${w.id + 1}">${workerArt(team(player))}</button>`
    }
    for (const c of p.scrappers) if (c.pos) {
      const u: UnitRef = { kind: 'scrapper', bay: c.bay }, k = targetKey(player, u), full = scrapperDurability(c)
      h += `<button class="unit scrapper p${player}${pick(k)}${isSelected(player, u)}${c.attacked ? ' used' : ''}" ${area(c.pos.x, c.pos.y, 2)} data-key="${k}" data-unit="${k}" data-peek="${player}:${c.bay}" aria-label="${scrapperTitle(c)}">${mechArt(team(player), !!c.weapon)}${c.weapon ? `<span class="damage">${damageDice(cardOf(c.weapon.card, 'weapon'))}</span>` : ''}<em>${c.bay}</em>${bar(full - c.damage, full)}</button>`
    }
  })
  if (s.current === YOU && s.phase === 'action') {
    const aim = sel?.kind === 'mount' ? attackArea(s, sel.mount, false)
      : sel?.kind === 'unit' && sel.unit.kind === 'scrapper' ? attackArea(s, sel.unit, sel.melee) : []
    for (const p of aim) h += `<i class="aim" ${area(p.x, p.y, 1)}></i>`
  }
  const big = sel?.kind === 'unit' && sel.unit.kind === 'scrapper'
  const costs = new Map(sel?.kind === 'unit' ? moves(s, YOU, sel.unit).map(m => [`to:${m.to.x},${m.to.y}`, m.cost]) : [])
  for (const [k, a] of options) if (a.type === 'move')
    h += `<button class="to${big ? ' big' : ''}" ${area(a.to.x, a.to.y, big ? 2 : 1)} data-key="${k}" aria-label="Move to column ${a.to.x + 1}, row ${a.to.y + 1} for ${costs.get(k)} energy"><i>${costs.get(k)}</i></button>`
  return `<div class="board">${h}</div>`
}

/** A scrapper's durability and the cards it is built from. */
function parts(player: number, c: Scrapper, button = ''): string {
  const full = scrapperDurability(c)
  return `<header><h2>${player === YOU ? 'Your' : "Computer's"} Scrapper ${c.bay}</h2>${button}</header>
    ${bar(full - c.damage, full)}
    <div class="hand">${[c.torso, c.legs, ...(c.weapon ? [c.weapon.card] : [])].map(id => cardTile(id, '', '', 'div')).join('')}${c.weapon ? '' : '<p>No weapon attached.</p>'}</div>`
}

/** The scrapper whose cards are in the side panel. */
const shown = () => (sel?.kind === 'unit' && sel.unit.kind === 'scrapper' ? { player: YOU, bay: sel.unit.bay } : inspect)

const popup = document.createElement('div')
popup.hidden = true
let pointer: { x: number; y: number } | null = null
/** Shows the cards of the scrapper, generator or garage weapon under the mouse next to it, or hides them if there is none. */
function peek() {
  // Looks through the move dots that can lie on top of a scrapper.
  const e = pointer && !dialog && !striking && !document.querySelector('dialog[open]') ? document.elementsFromPoint(pointer.x, pointer.y).find((x): x is HTMLElement => x instanceof HTMLElement && !!(x.dataset.peek || x.dataset.peekCard)) : null
  const [player, bay] = (e?.dataset.peek ?? '').split(':').map(Number)
  // One in the side panel needs no popup, which would only cover its targets and moves.
  const panel = shown(), inPanel = panel?.player === player && panel.bay === bay
  const c = e && !inPanel && s.players[player].scrappers.find(x => x.bay === bay)
  const card = e?.dataset.peekCard
  popup.hidden = !c && !card
  if (!e || popup.hidden) return
  popup.className = `parts popup p${player}`
  popup.innerHTML = c ? parts(player, c) : `<div class="hand">${cardTile(card!, '', '', 'div')}${e.dataset.note ? `<p>This weapon is ${e.dataset.note}.</p>` : ''}</div>`
  const at = e.getBoundingClientRect(), { offsetWidth: w, offsetHeight: h } = popup, gap = 10
  const x = at.right + gap + w <= innerWidth ? at.right + gap : at.left - gap - w
  popup.style.left = `${Math.max(4, Math.min(x, innerWidth - w - 4))}px`
  popup.style.top = `${Math.max(4, Math.min(at.top + at.height / 2 - h / 2, innerHeight - h - 4))}px`
}

/** The cards that make up the scrapper being looked at, or nothing. */
function partsPanel(): string {
  const look = shown()
  const c = look && s.players[look.player].scrappers.find(x => x.bay === look.bay)
  if (!look || !c) return ''
  return `<section class="parts p${look.player}">${parts(look.player, c, '<button data-do="close-parts">Close</button>')}</section>`
}

/** What a card in hand can be used for now, besides recycle. */
function uses(id: string): Action[] {
  const { type } = getCard(id)
  return legal.filter(a => (type === 'torso' || type === 'legs' ? a.type === 'build' && a[type] === id : a.type !== 'recycle' && 'card' in a && a.card === id))
}
const USE_LABEL = { generator: 'Connect', torso: 'Build', legs: 'Build', weapon: 'Attach', event: 'Play', scrap: '' }

/** A card in your hand, with buttons that appear when it is pointed at, focused or selected. */
function handCard(id: string): string {
  const c = getCard(id), mine = s.current === YOU && s.phase === 'action', on = sel?.kind === 'card' && sel.id === id
  const usable = mine && uses(id).length > 0
  const use = c.type === 'scrap' ? '' : `<button class="main" data-hand="use:${id}" ${usable ? '' : `disabled title="${mine ? 'You cannot pay for this, or there is nowhere to use it' : 'Wait for your turn'}"`}>${USE_LABEL[c.type]}</button>`
  return `<div class="held${on ? ' open' : ''}">${cardTile(id, `data-card="${id}"`, on ? ' on' : '')}<div class="card-actions">${use}<button data-hand="recycle:${id}" ${mine ? '' : 'disabled'}>Recycle +${c.recycle}${SCRAP}</button></div></div>`
}

/** Why a weapon that has no legal target cannot fire. */
function whyNoShot(m: Mount, from: string): string {
  const w = cardOf(m.card, 'weapon'), { energy } = s.players[YOU]
  if (m.disabledUntil >= s.round) return 'It is disabled.'
  if (m.fired) return 'It has already fired this round.'
  if (energy < w.energyCost) return `Not enough energy: it needs ${w.energyCost}${ENERGY} and you have ${energy}${ENERGY}.`
  return w.pattern === 'line'
    ? `No enemy in its line of fire. It shoots straight out from ${from}, up to ${w.range} squares, and heaps or units block it.`
    : `No enemy in range. It reaches ${w.minRange > 1 ? `${w.minRange} to ${w.range}` : `up to ${w.range}`} squares from ${from}.`
}

const DEPLOY_HINT = `Choose a highlighted square touching your garage. Deploying costs ${MOVE_COST}${ENERGY} and is your action; it can move from your next turn.`

/** What the current selection can do, or why it can do nothing. */
function hint(): string {
  const p = s.players[YOU]
  if (s.phase === 'over') return s.winner === YOU ? 'You won.' : 'The computer won.'
  if (ended()) return 'You have ended your turn, so you will pass until the round is over.'
  if (s.current !== YOU) return 'The computer is thinking…'
  if (!sel) return 'Your turn: take one action, or pass. Select a unit, garage weapon or card, or point at an empty place in your garage to build there.'
  if (sel.kind === 'mount') {
    const m = p.sections.find(x => sel?.kind === 'mount' && sel.mount.kind === 'section' && x.id === sel.mount.id)!.weapons[(sel.mount as { slot: number }).slot]
    return `${weaponLine(m.card)}. ${options.size ? 'Choose a highlighted target.' : `<b>${whyNoShot(m, 'this garage section')}</b>`}`
  }
  if (sel.kind === 'unit') {
    if (sel.unit.kind === 'worker') {
      if (p.energy < MOVE_COST) return 'You have no energy left for this worker.'
      if (!p.workers.find(w => sel?.kind === 'unit' && sel.unit.kind === 'worker' && w.id === sel.unit.id)!.pos) return DEPLOY_HINT
      if (p.hand.length >= MAX_HAND) return `Your hand is full (${MAX_HAND} cards). Use or recycle a card before digging.`
      return [...options.values()].some(a => a.type === 'dig') ? 'Click a highlighted heap to dig in it, or a square to move. Numbers show the energy each move costs.' : p.workers.find(w => sel?.kind === 'unit' && sel.unit.kind === 'worker' && w.id === sel.unit.id)!.dug.length
          ? 'This worker has dug in every heap it is touching. It can move to a different heap and dig there this round.' : 'Choose a square; the number is the energy it costs. Workers next to a heap can dig in it.'
    }
    const { bay } = sel.unit, c = p.scrappers.find(x => x.bay === bay)!
    if (!c.pos) return `${scrapperTitle(c)}. ${options.size ? DEPLOY_HINT : 'It cannot be deployed now.'}`
    const attack = [...options.values()].some(a => a.type === 'attack')
    const does = attack ? 'Choose a highlighted enemy to attack, or a dot to move. Each dot shows its energy cost.'
      : c.attacked ? 'It has already attacked this round.' + (options.size ? ' Choose a dot to move; each shows its energy cost.' : '')
      : `${c.weapon && !sel.melee ? whyNoShot(c.weapon, 'the scrapper') : 'No enemy in reach.'}${options.size ? ' Choose a dot to move; each shows its energy cost.' : ' It cannot move now.'}`
    return `${scrapperTitle(c)}. ${sel.melee ? `<b>Physical hit</b> (${MELEE_DAMAGE} damage, ${MELEE_COST}${ENERGY}). ` : ''}${does}`
  }
  const c = getCard(sel.id)
  if (c.type === 'scrap') return `Recycle this to gain ${c.recycle}${SCRAP}. It is a free action, and the card leaves the game.`
  if (c.type === 'torso' || c.type === 'legs') return 'Use the buttons on the card to build with this or recycle it.'
  if (c.type === 'event' && options.has('')) return `${esc(c.text)} Press Play on the card to use it.`
  if (options.size) return c.type === 'generator' ? 'Choose a garage section with an open slot.' : c.type === 'weapon' ? 'Choose an unarmed scrapper or a garage section.' : `${esc(c.text)} Choose a highlighted target.`
  return `You can't use this now: it costs ${cost(c)}${c.type === 'generator' ? ' and needs an open generator slot' : c.type === 'weapon' ? ' and needs an unarmed scrapper or open weapon slot' : ' and needs a valid target'}.`
}

/** The least a scrapper would cost you now, using stock parts or cards in your hand. */
const cheapestBuild = () => (['torso', 'legs'] as const).reduce((n, type) =>
  n + Math.min(...[`stock-${type}`, ...s.players[YOU].hand.filter(id => getCard(id).type === type)].map(id => cardOf(id, type).cost)), 0)

function controls(): string {
  const mine = s.current === YOU && s.phase === 'action'
  const b = (id: string, label: string, on: boolean, cls = '') => `<button data-do="${id}" class="${cls}" ${on ? '' : 'disabled'}>${label}</button>`
  let context = ''
  if (mine && sel?.kind === 'unit' && sel.unit.kind === 'scrapper') {
    const { bay } = sel.unit
    const hits = legal.some(a => a.type === 'attack' && a.melee && a.source.kind === 'scrapper' && a.source.bay === bay)
    const armed = s.players[YOU].scrappers.find(c => c.bay === bay)?.weapon
    if (armed) context += b('melee', sel.melee ? 'Use weapon instead' : 'Physical hit instead', hits || sel.melee)
  }
  return `<p class="hint">${hint()}</p><div class="buttons context">${context}</div>
    <div class="buttons main-actions">
      ${sel ? b('cancel', 'Cancel', true) : ''}
      ${ended() ? `<button data-do="end" class="end on" title="Stop passing and play on">Keep playing</button>` : `<button data-do="end" class="end" title="Pass every time until this round is over" ${mine ? '' : 'disabled'}>End my turn</button>`}
      ${b('pass', 'Pass', mine && !ended(), 'pass')}
    </div>`
}

/** The workers still in a garage. Yours show a button to deploy them when pointed at. */
function crew(i: number): string {
  const { workers, energy } = s.players[i], mine = s.current === YOU && s.phase === 'action'
  return `<div class="crew p${i}">${workers.filter(w => !w.pos).map(w => {
    const u: UnitRef = { kind: 'worker', id: w.id }
    const why = !mine ? 'Wait for your turn' : energy < MOVE_COST ? 'Not enough energy' : ''
    return `<div class="idle${isSelected(i, u)}" data-unit="${targetKey(i, u)}" title="${i === YOU && why ? why : `Worker ${w.id + 1}, in the garage`}">${workerArt(team(i))}${i === YOU ? `<button data-do="worker:${w.id}" aria-label="Deploy worker ${w.id + 1}" ${why ? 'disabled' : ''}>Deploy</button>` : ''}</div>`
  }).join('')}</div>`
}

function playerBox(i: number): string {
  const p = s.players[i]
  return `<div class="who p${i}${s.current === i && s.phase !== 'over' ? ' active' : ''}"><h2>${NAMES[i]}${s.starter === i ? ' <small>starts this round</small>' : ''}</h2>
    <span class="big" data-count="${i}:scrap">${p.scrap}${SCRAP}</span><span class="big" data-count="${i}:energy">${p.energy}<small>/${income(p)}</small>${ENERGY}</span>
    ${crew(i)}<small>${p.hand.length} card${p.hand.length === 1 ? '' : 's'}</small></div>`
}

const dice = ({ dice: d, die }: LogEntry) => (d ? `<span class="dice" aria-label="rolled ${d.join(', ')}">${d.map(n => (die === 6 ? String.fromCodePoint(0x267f + n) : `<i>${n}</i>`)).join('')}</span>` : '')
function logPanel(): string {
  return `<ol class="log" aria-label="Game log">${[...s.log].reverse().slice(0, 150).map(l =>
    l.player === null ? `<li class="round">${esc(l.text)}</li>` : `<li class="p${l.player}"><b>${NAMES[l.player]}</b> ${esc(l.text)} ${dice(l)}</li>`).join('')}</ol>`
}

function modal(): string {
  const box = (label: string, body: string) => `<div class="shade"><div class="modal" role="dialog" aria-modal="true" aria-label="${label}">${body}</div></div>`
  if (s.phase === 'dig' && s.current === YOU) {
    const { cards, heap } = s.pending!
    return box('Dig results', `<h2>Keep one card</h2><p>The rest are shuffled and go to the bottom of heap ${heap + 1}.</p><div class="choices">${cards.map((c, i) => cardTile(c, `data-choose="${i}"`)).join('')}</div>`)
  }
  if (dialog === 'build') {
    const p = s.players[YOU], t = cardOf(build.torso, 'torso'), l = cardOf(build.legs, 'legs'), total = t.cost + l.cost
    const list = (type: 'torso' | 'legs') => [`stock-${type}`, ...p.hand.filter(id => getCard(id).type === type)]
      .map(id => cardTile(id, `data-part="${type}:${id}" aria-pressed="${build[type] === id}"`, build[type] === id ? ' on' : '')).join('')
    const bays = freeBays(p)
    return box('Build a scrapper', `<h2>Build a scrapper</h2><h3>Torso</h3><div class="choices">${list('torso')}</div><h3>Legs</h3><div class="choices">${list('legs')}</div>
      <p>Bay: ${bays.map(b => `<button data-bay="${b}" class="${build.bay === b ? 'on' : ''}" aria-pressed="${build.bay === b}">${b}</button>`).join(' ')}</p>
      <p><b>${t.durability + l.durability} durability, move ${l.move}, ${total}${SCRAP}</b> (you have ${p.scrap}${SCRAP})</p>
      <div class="buttons"><button class="main" data-do="confirm-build" ${total > p.scrap ? 'disabled' : ''}>Build</button><button data-do="close">Cancel</button></div>`)
  }
  if (dialog === 'new') return box('New game', `<h2>New game</h2><form data-form="new"><label>Seed <input name="seed" inputmode="numeric" pattern="[0-9]{1,9}" placeholder="random" autocomplete="off"></label>
      <p>The same seed gives the same heaps and cards. This game is seed ${s.seed}.</p><div class="buttons"><button class="main">Start</button><button type="button" data-do="close">Cancel</button></div></form>`)
  if (s.phase === 'over' && !resultSeen) return box('Game over', `<h2>${s.winner === YOU ? 'You win!' : 'The computer wins'}</h2><p>${s.winner === YOU ? "The enemy's" : 'Your'} last garage section fell in round ${s.round}.</p>
      <div class="buttons"><button class="main" data-do="new">New game</button><button data-do="replay">Replay this seed</button><button data-do="view">View board</button></div>`)
  return ''
}

function render() {
  legal = s.current === YOU ? legalActions(s) : []
  options = optionsFor()
  const old = new Map([...root.querySelectorAll<HTMLElement>('[data-unit]')].map(e => [e.dataset.unit!, e.getBoundingClientRect()]))
  const focus = document.activeElement?.getAttribute('data-key'), focusDo = document.activeElement?.getAttribute('data-do')
  const scroll = root.querySelector('.hand-area .hand')?.scrollTop ?? 0
  const hand = s.players[YOU].hand
  root.innerHTML = `<main>
    <aside class="left"><header><h1>Scrapper Tactics</h1><span>Round ${s.round}</span></header>
      ${partsPanel() || `<h2>Log</h2>${logPanel()}`}
      ${playerBox(YOU)}
      <section class="panel" aria-live="polite">${controls()}</section>
    </aside>
    ${board()}
    <aside class="right">${playerBox(CPU)}
      <div class="buttons"><button data-do="new">New game</button><button data-do="help">How to play</button><button data-do="fast" class="${fast ? 'on' : ''}" aria-pressed="${fast}">Fast computer</button><button data-do="cheat" title="For testing: both sides gain ${CHEAT.scrap} scrap and ${CHEAT.energy} energy" ${s.phase === 'over' ? 'disabled' : ''}>Cheat</button></div>
      <section class="hand-area"><h2>Your hand <small>${hand.length} of ${MAX_HAND}</small></h2><div class="hand">${hand.map(handCard).join('') || '<p>No cards. Dig in a heap with a worker to find some.</p>'}</div></section></aside></main>${modal()}`
  root.querySelector('.hand-area .hand')!.scrollTop = scroll
  const dlg = root.querySelector<HTMLElement>('.modal')
  if (dlg) {
    root.querySelector('main')!.inert = true
    dlg.querySelector<HTMLElement>('input, .on, button')?.focus()
  } else if (focus) root.querySelector<HTMLElement>(`[data-key="${CSS.escape(focus)}"]`)?.focus()
  else if (focusDo) root.querySelector<HTMLElement>(`[data-do="${focusDo}"]`)?.focus()

  peek()

  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { route = null; return }
  for (const e of root.querySelectorAll<HTMLElement>('[data-unit]')) {
    const a = old.get(e.dataset.unit!), b = e.getBoundingClientRect()
    if (!a || (a.x === b.x && a.y === b.y)) continue
    // Slide underneath highlighted squares and other units, so they can still be clicked.
    e.style.zIndex = '1'
    // Follow the squares it passed through, starting from its bay if it has just left the garage.
    const along = route?.unit === e.dataset.unit ? route : null, end = along?.path.at(-1), cell = b.width / (e.classList.contains('scrapper') ? 2 : 1)
    const stops = along && end ? along.path.map(p => [(p.x - end.x) * cell, (p.y - end.y) * cell]) : [[0, 0]]
    if (Math.abs(a.x - b.x - stops[0][0]) + Math.abs(a.y - b.y - stops[0][1]) > 2) stops.unshift([a.x - b.x, a.y - b.y])
    const slide = e.animate(stops.map(([x, y]) => ({ transform: `translate(${x}px,${y}px)` })), { duration: e.dataset.unit === 'turn' ? 380 : Math.min(900, 160 + 60 * stops.length), easing: stops.length > 2 ? 'ease-in-out' : 'ease-out' })
    slide.onfinish = () => { e.style.zIndex = '' }
  }
  route = null
}

/** Briefly lights up whatever just took damage. */
function flash(before: GameState) {
  s.players.forEach((p, i) => {
    const hit = (key: string) => root.querySelector(`[data-key="${key}"]`)?.animate([{ filter: 'brightness(3) saturate(0)' }, { filter: 'none' }], { duration: 450 })
    for (const x of p.sections) if (x.damage > (before.players[i].sections.find(y => y.id === x.id)?.damage ?? 0)) hit(`${i}:section:${x.id}`)
    for (const c of p.scrappers) if (c.damage > (before.players[i].scrappers.find(y => y.bay === c.bay)?.damage ?? 0)) hit(`${i}:scrapper:${c.bay}`)
  })
}

function announceRound() {
  const ms = fast ? 1200 : 2300
  pauseUntil = performance.now() + ms * 0.85
  const first = s.starter === YOU ? 'You go first' : 'The computer goes first'
  banner(`Round ${s.round}`, s.round === 1 ? `You are ${team(YOU)}. ${first}` : first, `p${s.starter}`, ms)
}

function announceDrop() {
  const ms = fast ? 1400 : 2600
  pauseUntil = performance.now() + ms * 0.85
  banner('Scrap drop!', `${s.heaps.length} new heap${s.heaps.length > 1 ? 's' : ''} fell into the junkyard`, 'drop', ms)
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  root.querySelectorAll('.heap').forEach((e, i) => e.animate([
    { transform: 'translateY(-110vh) rotate(-25deg)' }, { transform: 'none', offset: 0.7, easing: 'ease-out' },
    { transform: 'translateY(-14px)', offset: 0.84, easing: 'ease-in' }, { transform: 'none' },
  ], { duration: ms * 0.3, delay: i * ms * 0.07, easing: 'ease-in', fill: 'backwards' }))
}

/** Shows gains flying to their counters, whose turn has begun, and the start of a round. */
function celebrate(before: GameState, card?: DOMRect) {
  const newRound = s.round > before.round
  s.players.forEach((p, i) => {
    const counter = (kind: string) => () => root.querySelector(`[data-count="${i}:${kind}"]`)
    const source = i === before.current ? card : undefined
    const scrap = p.scrap - before.players[i].scrap, energy = p.energy - before.players[i].energy
    if (scrap > 0) gain(`+${scrap}${SCRAP}`, 'scrap', source, counter('scrap'))
    if (newRound) for (const g of root.querySelectorAll<HTMLElement>(`.garage.p${i} .chip.gen`)) gain(`+${g.dataset.energy}${ENERGY}`, 'energy', g.getBoundingClientRect(), counter('energy'))
    else if (energy > 0) gain(`+${energy}${ENERGY}`, 'energy', source, counter('energy'))
  })
  if (s.phase === 'over') return
  if (newRound) announceRound()
  if (s.drops > before.drops) announceDrop()
  if (newRound || s.current !== before.current) {
    const color = s.current === YOU ? 'var(--you)' : 'var(--cpu)'
    pulse(root.querySelector(`.who.p${s.current}`), color)
    for (const g of root.querySelectorAll(`.garage.p${s.current}`)) pulse(g, color)
  }
}

// ---------- input ----------

/** Opens the choice of parts, starting with the selected card if it is one. */
function openBuild(bay: number) {
  build = { torso: 'stock-torso', legs: 'stock-legs', bay }
  if (sel?.kind === 'card') {
    const t = getCard(sel.id).type
    if (t === 'torso' || t === 'legs') build[t] = sel.id
  }
  dialog = 'build'
  render()
}

function command(id: string) {
  if (id.startsWith('worker:')) {
    sel = { kind: 'unit', unit: { kind: 'worker', id: Number(id.slice(7)) }, melee: false }
    inspect = null
    return render()
  }
  const [place, where] = id.split(':')
  if (place === 'lot') return act({ type: 'expand', side: where as 'left' | 'right' })
  if (place === 'slot') return act({ type: 'generator', card: 'stock-generator', section: where as SectionId })
  if (place === 'bay') return openBuild(Number(where))
  switch (id) {
    case 'cancel': sel = null; break
    case 'close-parts': inspect = null; if (sel?.kind === 'unit') sel = null; break
    case 'close': dialog = null; break
    case 'new': dialog = id; break
    // The computer waits until the tutorial is closed.
    case 'help': clearTimeout(timer); return openTutorial(() => { if (s) schedule() })
    case 'start': return start_(randomSeed())
    case 'seeded': return start_(linked!)
    case 'view': resultSeen = true; break
    case 'replay': return start_(s.seed)
    case 'fast': fast = !fast; schedule(); break
    case 'cheat': {
      if (striking) return
      const before = s
      s = cheat(s)
      render()
      return celebrate(before)
    }
    case 'pass': return act({ type: 'pass' })
    case 'end':
      if (!ended()) {
        endedRound = s.round
        return act({ type: 'pass' })
      }
      endedRound = 0
      if (s.current === YOU) clearTimeout(timer)
      break
    case 'melee': if (sel?.kind === 'unit') sel = { ...sel, melee: !sel.melee }; break
    case 'confirm-build': return act({ type: 'build', ...build })
  }
  render()
}

/** Buttons on a card in hand. Acts at once if there is only one way to use the card. */
function handAction(what: string, id: string) {
  if (what === 'recycle') return act({ type: 'recycle', card: id })
  sel = { kind: 'card', id }
  const { type } = getCard(id), ways = uses(id)
  if (type === 'torso' || type === 'legs') return openBuild(freeBays(s.players[YOU])[0])
  if (ways.length === 1) return act(ways[0])
  render()
}

function clickPiece(key: string) {
  const a = options.get(key)
  if (a) return act(a)
  const [player, kind, id, slot] = key.split(':'), mine = s.current === YOU && s.phase === 'action'
  if (kind === 'scrapper' && !(mine && player === String(YOU))) {
    // Just looking, at an enemy or while waiting.
    if (player !== String(YOU) || sel?.kind !== 'unit') sel = null
    inspect = { player: Number(player), bay: Number(id) }
    return render()
  }
  if (!mine || player !== String(YOU)) return
  inspect = null
  if (kind === 'worker') sel = { kind: 'unit', unit: { kind, id: Number(id) }, melee: false }
  else if (kind === 'scrapper') sel = { kind: 'unit', unit: { kind, bay: Number(id) }, melee: !s.players[YOU].scrappers.find(c => c.bay === Number(id))!.weapon }
  else if (kind === 'mount') sel = { kind: 'mount', mount: { kind: 'section', id: id as SectionId, slot: Number(slot) } }
  else return
  render()
}

export function start(el: HTMLElement) {
  root = el
  layGround()
  buildGarages()
  document.body.append(popup)
  document.addEventListener('pointermove', ev => { pointer = ev.pointerType === 'mouse' ? { x: ev.clientX, y: ev.clientY } : null; peek() })
  document.documentElement.addEventListener('pointerleave', () => { pointer = null; peek() })
  root.addEventListener('click', ev => {
    const e = (ev.target as HTMLElement).closest<HTMLElement>('[data-hand],[data-do],[data-choose],[data-part],[data-bay],[data-card],[data-key]')
    if (!e) return
    const d = e.dataset
    if (d.hand) {
      // Ignore the second half of a double-click: another card has moved under the pointer.
      if (ev.detail > 1) return
      const [what, id] = d.hand.split(':')
      handAction(what, id)
    } else if (d.do) command(d.do)
    else if (d.choose) act({ type: 'choose', index: Number(d.choose) })
    else if (d.part) { const [t, id] = d.part.split(':'); build[t as 'torso' | 'legs'] = id; render() }
    else if (d.bay) { build.bay = Number(d.bay); render() }
    else if (d.card) { if (s.current === YOU && s.phase === 'action') { sel = { kind: 'card', id: d.card }; render() } }
    else if (d.key) {
      // A garage weapon or bay inside a highlighted garage counts as clicking the garage.
      const garage = e.parentElement?.closest<HTMLElement>('.garage')?.dataset.key
      clickPiece(!options.has(d.key) && garage && options.has(garage) ? garage : d.key)
    }
  })
  root.addEventListener('submit', ev => {
    ev.preventDefault()
    const text = String(new FormData(ev.target as HTMLFormElement).get('seed') ?? '').trim()
    start_(text ? Number(text) : randomSeed())
  })
  document.addEventListener('keydown', ev => {
    if (striking) return
    if (ev.key === 'Escape' && (dialog || sel || inspect)) { if (dialog) dialog = null; else sel = inspect = null; render() }
    if ((ev.key === 'Enter' || ev.key === ' ') && (ev.target as HTMLElement).matches?.('.garage[role=button]')) { ev.preventDefault(); (ev.target as HTMLElement).click() }
  })
  const seed = Number(new URLSearchParams(location.search).get('seed'))
  linked = Number.isInteger(seed) && seed > 0 ? seed : null
  root.innerHTML = splash(linked)
  root.querySelector<HTMLElement>('.splash .main')!.focus({ focusVisible: false } as FocusOptions)
}
