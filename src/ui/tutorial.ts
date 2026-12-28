/** The animated "How to play": short scenes acted out on a small junkyard, using the game's own art and cards. */
import { covers } from '../engine/board'
import { cardOf } from '../engine/cards'
import { BOARD, DIG_COST, DIG_DEPTH, EXPANSION, MAIN, MAX_HAND, MELEE_COST, MELEE_DAMAGE, MOVE_COST, WORKER_MOVE } from '../engine/constants'
import type { SectionId } from '../engine/types'
import { ENERGY, SCRAP, bar, cardTile, damageDice, name } from './describe'
import { banner, calm, gain, pulse, showAttack, showDig } from './effects'
import { heapArt } from './heap'
import { mechArt, workerArt } from './robots'
import { team } from './teams'

const YOU = 0, CPU = 1
/** Rows of junkyard between the garages, and how many rows tall a garage is drawn. */
const FIELD = 6, DEPTH = 3.3
const TORSO = 'torso-oil-drum-chest', LEGS = 'legs-wheelbarrow-base', WEAPON = 'weapon-arc-welder'
const JUNK = 'scrap-bent-bicycle', MOTOR = 'generator-lawnmower-motor', STOCK = 'stock-generator', EVENT = 'event-lucky-haul'
const durability = () => cardOf(TORSO, 'torso').durability + cardOf(LEGS, 'legs').durability

type XY = [number, number]
type Bay = 'empty' | 'parked' | 'armed' | 'out'
interface Garage { el: HTMLElement; player: number; id: SectionId; left: number; gens: string[]; guns: string[]; bays: Bay[] }

const dialog = document.createElement('dialog')
dialog.className = 'tutorial'
dialog.setAttribute('aria-labelledby', 'tutorial-title')
document.body.append(dialog)

let stage: HTMLElement, steps: HTMLElement, prop: HTMLElement, layer: HTMLElement, cursor: HTMLElement
let current = 0
/** Changes whenever a scene starts or the tutorial closes, which stops the scene that was playing. */
let run = 0
let paused = false
let frozen: Animation[] = []
/** How much longer the latest line needs to be read. */
let reading = 0
const STOP = Symbol('scene stopped')

// ---------- what scenes are made of ----------

async function wait(ms: number) {
  const mine = run
  for (let last = performance.now(); ms > 0;) {
    await new Promise(done => setTimeout(done, Math.min(ms, 40)))
    if (mine !== run) throw STOP
    const now = performance.now()
    if (!paused) { ms -= now - last; reading -= now - last }
    last = now
  }
}
/** Waits for an effect that keeps its own time. */
async function until(effect: Promise<void>) {
  const mine = run
  await effect
  if (mine !== run) throw STOP
  await wait(1)
}
/** Adds a line of explanation, once the one before it has had time to be read. */
async function say(html: string) {
  await wait(reading)
  steps.querySelector('.now')?.classList.remove('now')
  const li = document.createElement('li')
  li.className = 'now'
  li.innerHTML = html
  steps.append(li)
  steps.scrollTop = steps.scrollHeight
  reading = Math.max(2000, li.textContent!.length * 48)
  await wait(700)
}

/** Puts something on the stage. The junkyard's top left square is 0, 0. */
function put(cls: string, [x, y]: XY, w: number, h: number, html = ''): HTMLElement {
  const e = document.createElement('div')
  e.className = `at ${cls}`
  for (const [k, v] of Object.entries({ x, y, w, h })) e.style.setProperty(`--${k}`, String(v))
  e.innerHTML = html
  stage.append(e)
  return e
}
const worker = (player: number, at: XY) => put(`unit worker p${player}`, at, 1, 1, workerArt(team(player)))
const mechBody = (player: number, armed: boolean, bay: number, left = durability()) =>
  `${mechArt(team(player), armed)}${armed ? `<span class="damage">${damageDice(cardOf(WEAPON, 'weapon'))}</span>` : ''}<em>${bay}</em>${bar(left, durability())}`
const mech = (player: number, at: XY, armed: boolean, bay = 1) => put(`unit scrapper p${player}`, at, 2, 2, mechBody(player, armed, bay))
const heapBody = (index: number, cards: number) => `${heapArt(index, cards)}<span><b>${cards}</b> <small>cards</small></span>`
const heap = (index: number, at: XY, cards = 18) => put('heap', at, 2, 2, heapBody(index, cards))

function drawGarage(g: Garage) {
  const spec = g.id === 'main' ? MAIN : EXPANSION, first = { main: 1, left: 3, right: 4 }[g.id]
  if (g.left <= 0) {
    g.el.className = `at lot wreck ${g.id === 'main' ? 'main' : 'side'}`
    g.el.innerHTML = '<span>Destroyed</span>'
    return
  }
  const row = (n: number, f: (i: number) => string) => `<div class="row">${Array.from({ length: n }, (_, i) => f(i)).join('')}</div>`
  g.el.innerHTML = bar(g.left, spec.durability)
    + row(spec.generatorSlots, i => (g.gens[i] ? `<span class="chip gen">⚡${cardOf(g.gens[i], 'generator').energy}</span>` : '<span class="chip none plinth">⚡</span>'))
    + row(spec.weaponSlots, i => (g.guns[i] ? `<span class="chip gun plate">${name(g.guns[i])}</span>` : '<span class="chip none plate">weapon</span>'))
    + row(g.id === 'main' ? 2 : 1, i => {
      const bay = g.bays[i] ?? 'empty', n = first + i
      return bay === 'empty' ? `<span class="chip none door"><b>bay ${n}</b></span>` : bay === 'out' ? `<span class="chip out open">${n} is out</span>`
        : `<span class="chip parked open">${mechArt(team(g.player), bay === 'armed')}${n}</span>`
    })
}
function garage(player: number, id: SectionId = 'main', gens = [STOCK]): Garage {
  const x = { left: 0, main: 3, right: 9 }[id], main = id === 'main'
  const el = put(`garage ${main ? 'main' : 'side'} p${player}`, [x, player === YOU ? FIELD : -DEPTH], main ? 6 : 3, DEPTH)
  const g: Garage = { el, player, id, left: (main ? MAIN : EXPANSION).durability, gens, guns: [], bays: [] }
  drawGarage(g)
  return g
}
/** Both main garages. `out` lists the players whose first scrapper is in the junkyard. */
function both(...out: number[]) {
  const pair = [garage(YOU), garage(CPU)] as const
  for (const i of out) { pair[i].bays = ['out']; drawGarage(pair[i]) }
  return pair
}

function flash(e: Element) { e.animate([{ filter: 'brightness(3) saturate(0)' }, { filter: 'none' }], 450) }
function hurt(g: Garage, damage: number) { g.left = Math.max(0, g.left - damage); drawGarage(g); flash(g.el) }

/** Moves a unit along squares. */
async function walk(e: HTMLElement, path: XY[]) {
  const cell = stage.clientWidth / BOARD, [ex, ey] = path[path.length - 1], ms = 160 + 130 * path.length
  e.style.setProperty('--x', String(ex))
  e.style.setProperty('--y', String(ey))
  if (!calm()) e.animate(path.map(([x, y]) => ({ transform: `translate(${(x - ex) * cell}px, ${(y - ey) * cell}px)` })), { duration: ms, easing: 'ease-in-out' })
  await wait(ms + 150)
}

let pointer: XY = [0, 0]
/** Moves the pretend mouse pointer onto something. */
async function point(e: Element) {
  const r = e.getBoundingClientRect(), to: XY = [r.x + r.width / 2, r.y + r.height / 2]
  const at = ([x, y]: XY) => `translate(${x}px, ${y}px)`
  cursor.hidden = false
  cursor.style.transform = at(to)
  if (!calm()) cursor.animate([{ transform: at(pointer) }, { transform: at(to) }], { duration: 650, easing: 'ease-in-out' })
  pointer = to
  await wait(calm() ? 300 : 750)
}
async function click(e: Element) {
  await point(e)
  const ring = document.createElement('i')
  ring.className = 'ring'
  ring.style.left = `${pointer[0]}px`
  ring.style.top = `${pointer[1]}px`
  layer.append(ring)
  ring.animate([{ transform: 'scale(.2)', opacity: 1 }, { transform: 'scale(1)', opacity: 0 }], 420).onfinish = () => ring.remove()
  await wait(300)
}
const rest = () => { cursor.hidden = true }

/** Shows a button or a card beside the stage, as in the game's side panels. */
function show(html: string) {
  prop.innerHTML = html
  if (!calm()) prop.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], 220)
}
const held = (id: string, label: string) => show(`<div class="held open">${cardTile(id, '', '', 'div')}<div class="card-actions"><button class="main">${label}</button></div></div>`)
/** Workers waiting in the garage, as in the game's player box. */
const crew = (n: number) => show(`<div class="crew p0">${Array.from({ length: n }, (_, i) => `<div class="idle${i ? '' : ' open'}">${workerArt(team(YOU))}<button>Deploy</button></div>`).join('')}</div>`)
const press = async () => { await click(prop.querySelector('button')!); rest() }

const counter = (kind: 'scrap' | 'energy') => dialog.querySelector<HTMLElement>(`.hud .${kind}-count`)!
const count = (kind: 'scrap' | 'energy') => Number(counter(kind).textContent)
function have(scrap: number, energy: number) { counter('scrap').textContent = String(scrap); counter('energy').textContent = String(energy) }
function pay(kind: 'scrap' | 'energy', n: number) {
  const e = counter(kind)
  e.textContent = String(count(kind) - n)
  e.animate([{ color: '#ff6a4e', transform: 'scale(1.4)' }, { transform: 'none' }], 500)
}
/** Flies a gain to its counter. */
async function earn(kind: 'scrap' | 'energy', n: number, from: Element) {
  gain(`+${n}${kind === 'scrap' ? SCRAP : ENERGY}`, kind, from.getBoundingClientRect(), () => counter(kind), layer)
  await wait(1150)
  counter(kind).textContent = String(count(kind) + n)
}
async function powerUp(g: Garage) {
  const chips = [...g.el.querySelectorAll('.gen')]
  await Promise.all(g.gens.map((id, i) => earn('energy', cardOf(id, 'generator').energy, chips[i])))
}

/** A panel in the middle of the stage, like the game's own pop-ups. */
function sheet(html: string): HTMLElement {
  const e = document.createElement('div')
  e.className = 'sheet'
  e.innerHTML = html
  stage.append(e)
  if (!calm()) e.animate([{ opacity: 0, transform: 'scale(.92)' }, { opacity: 1, transform: 'none' }], 200)
  return e
}
const cards = (ids: string[]) => `<div class="choices">${ids.map(id => cardTile(id, '', '', 'div')).join('')}</div>`
function label(player: number, text: string) {
  stage.querySelector('.tag')?.remove()
  put(`tag p${player}`, [4, player === YOU ? FIELD - 1.2 : 0.2], 4, 1, text)
}

const area = ([x, y]: XY, w: number, h = w) => ({ x, y, w, h })
/** Marks the squares a weapon can hit from a scrapper. */
function aim(weapon: string, from: XY, grid = new Uint8Array(BOARD * BOARD)) {
  stage.querySelectorAll('.aim').forEach(e => e.remove())
  const w = cardOf(weapon, 'weapon')
  for (let y = 0; y < FIELD; y++) for (let x = 0; x < BOARD; x++)
    if (covers(w, area(from, 2), area([x, y], 1), grid)) put('aim', [x, y], 1, 1)
}

// ---------- the scenes ----------

const SCENES: { title: string; play: () => Promise<void> }[] = [
  {
    title: 'The goal',
    async play() {
      const [mine, enemy] = both(YOU), side = garage(CPU, 'left', []), fighter = mech(YOU, [2, 3], true)
      have(3, 2)
      await say(`You run the <b class="you">${team(YOU)}</b> garage. The computer runs the <b class="cpu">${team(CPU)}</b> one. Colors are picked at random each game.`)
      pulse(mine.el, 'var(--you)')
      await wait(900)
      for (const g of [enemy, side]) pulse(g.el, 'var(--cpu)')
      await say(`Build robots called scrappers and send them across the junkyard. Destroy <b>every</b> enemy section to win: the main garage (${MAIN.durability} durability) and each expansion (${EXPANSION.durability}).`)
      await walk(fighter, [[2, 3], [2, 2], [2, 1], [2, 0]])
      for (const n of [5, 3]) { hurt(side, n); await wait(650) }
      await say("Damage stays from round to round, and a destroyed section can't be rebuilt.")
      for (const n of [9, 8, 7, 6]) { hurt(enemy, n); await wait(550) }
      banner('You win!', 'Every enemy section is destroyed', 'p0', 2600, stage)
      await wait(2500)
    },
  },
  {
    title: 'Rounds and turns',
    async play() {
      const [mine] = both(), a = worker(YOU, [4, 4]), b = worker(CPU, [7, 1])
      mine.gens = [STOCK, STOCK]
      drawGarage(mine)
      have(3, 0)
      await say(`A round starts with your generators making energy ${ENERGY}. Energy pays for moving, digging and attacking.`)
      await powerUp(mine)
      await say('You and the computer then take turns. On your turn, take <b>one action</b> or pass.')
      label(YOU, 'Your turn')
      await wait(500)
      pay('energy', MOVE_COST)
      await walk(a, [[4, 4], [4, 3], [4, 2]])
      label(CPU, "Computer's turn")
      await wait(500)
      await walk(b, [[7, 1], [7, 2], [7, 3]])
      label(YOU, 'Your turn')
      await wait(500)
      pay('energy', MOVE_COST)
      await walk(a, [[4, 2], [5, 2], [6, 2]])
      await say(`When both of you pass in a row, the round ends. Unspent energy ${ENERGY} is lost, but scrap ${SCRAP} is kept.`)
      label(CPU, 'Pass')
      await wait(900)
      await say('If you have nothing left to do, <b>End my turn</b> passes for you until the round is over.')
      label(YOU, 'Pass')
      await wait(900)
      stage.querySelector('.tag')?.remove()
      pay('energy', count('energy'))
      banner('Round 2', 'The computer goes first', 'p1', 2000, stage)
      await wait(1900)
      await powerUp(mine)
      await say('You and the computer swap who goes first each round.')
    },
  },
  {
    title: 'Digging for cards',
    async play() {
      both()
      const pile = heap(1, [9, 0])
      have(3, 5)
      await say('Workers find your cards. Point at one next to your scrap and energy, then press Deploy.')
      crew(3)
      await press()
      const choices = [3, 4, 5, 6, 7, 8].map(x => put('to', [x, FIELD - 1], 1, 1, `<i>${MOVE_COST}</i>`))
      await say(`Deploying costs ${MOVE_COST}${ENERGY} and puts it on a square touching your garage. That is your action for the turn.`)
      await click(choices[5])
      rest()
      choices.forEach(e => e.remove())
      crew(2)
      prop.querySelector('.open')!.classList.remove('open')
      const home: XY = [8, FIELD - 1], w = worker(YOU, home)
      pay('energy', MOVE_COST)
      await wait(700)
      label(CPU, "Computer's turn")
      await wait(1000)
      stage.querySelector('.tag')?.remove()
      await click(w)
      w.classList.add('on')
      const spots = new Map<string, HTMLElement>()
      for (let y = 0; y < FIELD; y++) for (let x = 0; x < BOARD; x++) {
        const energy = Math.ceil((Math.abs(x - home[0]) + home[1] - y) / WORKER_MOVE) * MOVE_COST
        if (!energy || energy > count('energy') || (y < 2 && (x === 9 || x === 10))) continue
        spots.set(`${x},${y}`, put('to', [x, y], 1, 1, `<i>${energy}</i>`))
      }
      await say(`From then on it can move. The numbers show the cost: 1${ENERGY} for every ${WORKER_MOVE} squares, as far as you can pay for.`)
      const spot = spots.get('9,2')!, price = Number(spot.textContent)
      await click(spot)
      rest()
      spots.forEach(e => e.remove())
      pay('energy', price)
      await walk(w, [home, [9, 5], [9, 4], [9, 3], [9, 2]])
      w.classList.remove('on')
      await say(`A worker touching a heap can dig in it for ${DIG_COST}${ENERGY}.`)
      pile.classList.add('can')
      await click(pile)
      rest()
      pile.classList.remove('can')
      pay('energy', DIG_COST)
      await until(showDig(w, pile, 1100, layer))
      const found = sheet(`<h3>Keep one card</h3>${cards([JUNK, WEAPON, MOTOR])}`)
      await say(`Look at the top ${DIG_DEPTH} cards and keep one. The rest go to the bottom of the heap.`)
      const card = found.querySelectorAll('.card')[1]
      await click(card)
      card.classList.add('picked')
      await wait(500)
      rest()
      found.remove()
      pile.innerHTML = heapBody(1, 17)
      show(cardTile(WEAPON, '', '', 'div'))
      await say(`Each worker can dig once a round in every heap it touches. Your hand holds up to ${MAX_HAND} cards.`)
    },
  },
  {
    title: 'Scrap and your garage',
    async play() {
      const [mine] = both()
      have(3, 2)
      await say(`Scrap ${SCRAP} pays for everything you build. Get more by recycling cards from your hand.`)
      held(JUNK, `Recycle +${cardOf(JUNK, 'scrap').recycle}${SCRAP}`)
      await press()
      const from = prop.firstElementChild!
      await earn('scrap', cardOf(JUNK, 'scrap').recycle, from)
      show('')
      await say('Recycling is free: it does not use up your action. Any card can be recycled, but it then leaves the game.')
      await say('Connect generators to make more energy each round, starting next round.')
      held(MOTOR, 'Connect')
      await press()
      pay('scrap', cardOf(MOTOR, 'generator').cost)
      show('')
      mine.gens.push(MOTOR)
      drawGarage(mine)
      pulse(mine.el.querySelectorAll('.gen')[1], 'var(--go)')
      await wait(900)
      await say(`Point at the empty lot beside your garage to expand. You get room for more generators, another scrapper and a weapon. It is also one more section the enemy must destroy.`)
      const lot = put('lot hovered', [9, FIELD], 3, DEPTH, `Empty lot<button class="quick">Expand ${EXPANSION.cost}${SCRAP}</button>`)
      await click(lot)
      rest()
      lot.remove()
      show('')
      pay('scrap', EXPANSION.cost)
      const added = garage(YOU, 'right', [])
      if (!calm()) added.el.animate([{ transform: 'translateY(40%)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 450, easing: 'ease-out' })
      await wait(900)
    },
  },
  {
    title: 'Building a scrapper',
    async play() {
      const [mine] = both(), torso = cardOf(TORSO, 'torso'), legs = cardOf(LEGS, 'legs'), gun = cardOf(WEAPON, 'weapon')
      have(torso.cost + legs.cost + gun.cost + 1, 4)
      await say('A scrapper needs a torso and legs. Use cards from your hand, or stock parts, which are always for sale. Point at an empty bay to build one there.')
      const door = mine.el.querySelector('.door')!
      await point(door)
      door.classList.add('hovered')
      door.insertAdjacentHTML('beforeend', '<button class="quick">Build</button>')
      await click(door)
      rest()
      const plan = sheet(`<h3>Build a scrapper</h3>${cards([TORSO, LEGS])}<p><b>${durability()} durability, move ${legs.move}, ${torso.cost + legs.cost}${SCRAP}</b></p><button class="main">Build</button>`)
      await say(`Its durability is both parts added together. Its legs set how many squares it can move per energy.`)
      await wait(1200)
      await click(plan.querySelector('button')!)
      rest()
      plan.remove()
      show('')
      pay('scrap', torso.cost + legs.cost)
      mine.bays = ['parked']
      drawGarage(mine)
      pulse(mine.el.querySelector('.parked'), 'var(--go)')
      await wait(900)
      await say('It waits in a bay of your garage. Give it a weapon from your hand.')
      held(WEAPON, 'Attach')
      await press()
      await click(mine.el.querySelector('.parked')!)
      rest()
      show('')
      pay('scrap', gun.cost)
      mine.bays = ['armed']
      drawGarage(mine)
      await wait(700)
      await say('Then deploy it next to your garage. On later turns it can move and fight. The label over it shows the dice it rolls for damage.')
      mine.bays = ['out']
      drawGarage(mine)
      pay('energy', MOVE_COST)
      const built = mech(YOU, [4, 4], true)
      await wait(2600)
      pay('energy', MOVE_COST)
      await walk(built, [[4, 4], [4, 3], [4, 2]])
      await say('Your garage has weapon slots too, which can hit enemies that come close.')
      pulse(mine.el.querySelector('.plate'), 'var(--go)')
      await wait(900)
    },
  },
  {
    title: 'Attacking',
    async play() {
      const [, enemy] = both(YOU, CPU), gun = cardOf(WEAPON, 'weapon'), spot: XY = [4, gun.range - 1]
      const start: XY = [4, 4], fighter = mech(YOU, start, true), foe = mech(CPU, [9, 1], false)
      have(2, 5)
      await say('Move a scrapper until an enemy is in range.')
      await click(fighter)
      fighter.classList.add('on')
      pay('energy', MOVE_COST)
      rest()
      await walk(fighter, [start, [4, 3], spot])
      aim(WEAPON, spot)
      enemy.el.classList.add('sighted', 'can')
      enemy.el.insertAdjacentHTML('beforeend', `<span class="sights">◎ In range<b>${damageDice(gun)} damage</b></span>`)
      await say('Red squares show where the selected weapon can hit. Anything you can attack is highlighted.')
      await say(`Click a target to fire. This weapon costs ${gun.energyCost}${ENERGY} and rolls ${damageDice(gun)}, which means ${gun.dice} dice with ${gun.die} sides.`)
      await click(enemy.el)
      rest()
      pay('energy', gun.energyCost)
      const roll = Array.from({ length: gun.dice }, (_, i) => gun.die - 1 - (i % 2)), total = roll.reduce((a, b) => a + b, 0)
      await until(showAttack(`You attacked the computer's main garage with ${gun.name}`, roll, gun.die, total, 'p0', 1300, 1700, stage))
      enemy.el.classList.remove('sighted', 'can')
      fighter.classList.remove('on')
      stage.querySelectorAll('.aim').forEach(e => e.remove())
      hurt(enemy, total)
      await wait(1900)
      await say('Each scrapper and each weapon can attack only once per round.')
      await say(`A scrapper can also hit something it is touching, even without a weapon: ${MELEE_COST}${ENERGY} for ${MELEE_DAMAGE} damage.`)
      await walk(foe, [[9, 1], [8, 1], [7, 1], [6, 1]])
      const lunge = stage.clientWidth / BOARD * 0.5
      if (!calm()) foe.animate([{ transform: 'none' }, { transform: `translateX(${-lunge}px)` }, { transform: 'none' }], 380)
      await wait(200)
      fighter.innerHTML = mechBody(YOU, true, 1, durability() - MELEE_DAMAGE)
      flash(fighter)
      await wait(800)
      await say('A scrapper is destroyed when its damage reaches its durability. Its owner gets some scrap back for the parts.')
    },
  },
  {
    title: 'Weapon patterns',
    async play() {
      const from: XY = [2, 2], pile: XY = [4, 2], far: XY = [6, 2], near: XY = [3, 1]
      both(YOU, CPU)
      mech(YOU, from, false)
      heap(3, pile)
      const foes = [{ e: mech(CPU, far, false), at: area(far, 2) }, { e: worker(CPU, near), at: area(near, 1) }]
      have(2, 5)
      const grid = new Uint8Array(BOARD * BOARD)
      for (const r of [area(pile, 2), ...foes.map(f => f.at)]) for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) grid[y * BOARD + x] = 1
      const demo = async (weapon: string, text: string) => {
        await wait(reading)
        show(cardTile(weapon, '', '', 'div'))
        aim(weapon, from, grid)
        for (const f of foes) f.e.classList.toggle('can', covers(cardOf(weapon, 'weapon'), area(from, 2), f.at, grid))
        await say(text)
        await wait(1900)
      }
      await say('Every weapon card has a picture of the squares it can hit around your scrapper.')
      await demo('weapon-hubcap-launcher', '<b>Line</b> shoots straight, and is blocked by heaps and units. The heap protects the scrapper behind it.')
      await demo('weapon-arc-welder', '<b>Radius</b> hits anything in range, even past a heap.')
      await demo('weapon-paint-can-mortar', '<b>Arc</b> also fires over things and reaches further, but it can\'t hit enemies that are too close.')
    },
  },
  {
    title: 'Good to know',
    async play() {
      both(YOU)
      const last = heap(0, [8, 2], 1), w = worker(YOU, [8, 4]), fighter = mech(YOU, [1, 3], true)
      have(4, 3)
      await say('When the last heap is used up, everything that has left the game drops back in as new heaps.')
      pay('energy', DIG_COST)
      await until(showDig(w, last, 900, layer))
      last.remove()
      banner('Scrap drop!', '4 new heaps fell into the junkyard', 'drop', 2200, stage)
      const spots: XY[] = [[0, 0], [4, 1], [7, 1], [10, 2]]
      spots.forEach((at, i) => {
        const e = heap(i, at, 15)
        if (!calm()) e.animate([{ transform: 'translateY(-110vh) rotate(-25deg)' }, { transform: 'none', offset: 0.75, easing: 'ease-out' }, { transform: 'translateY(-12px)', offset: 0.87 }, { transform: 'none' }],
          { duration: 800, delay: i * 180, easing: 'ease-in', fill: 'backwards' })
      })
      await wait(2300)
      await say('Point at any scrapper, generator or garage weapon to see its cards, even the computer\'s. Click a scrapper to keep them on screen.')
      await point(fighter)
      show(cardTile(WEAPON, '', '', 'div'))
      await wait(1800)
      rest()
      await say('Event cards have a one-time effect. Play them from your hand as your action.')
      show(cardTile(EVENT, '', '', 'div'))
      await wait(1800)
      await say('Press Esc to cancel a selection. You can open this guide again at any time.')
    },
  },
]

// ---------- the window ----------

function freeze(on: boolean) {
  paused = on
  if (on) {
    frozen = dialog.getAnimations({ subtree: true }).filter(a => a.playState === 'running')
    frozen.forEach(a => a.pause())
  } else {
    frozen.forEach(a => a.play())
    frozen = []
  }
  const b = dialog.querySelector<HTMLElement>('[data-tutorial=pause]')!
  b.textContent = on ? 'Resume' : 'Pause'
}

async function play(index: number) {
  const mine = ++run
  current = index
  freeze(false)
  reading = 0
  layer.replaceChildren(cursor)
  cursor.hidden = true
  steps.replaceChildren()
  prop.replaceChildren()
  stage.innerHTML = `<i class="at ground" style="--x:0;--y:0;--w:${BOARD};--h:${FIELD}"></i>`
  for (let y = 0; y < FIELD; y++) for (let x = 0; x < BOARD; x++) put('cell', [x, y], 1, 1)
  const r = stage.getBoundingClientRect()
  pointer = [r.x + r.width / 2, r.y + r.height / 2]
  const last = index === SCENES.length - 1, { title, play: act } = SCENES[index]
  dialog.querySelector('h2')!.innerHTML = `${title} <small>${index + 1} of ${SCENES.length}</small>`
  dialog.querySelectorAll('.dots button').forEach((b, i) => (i === index ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current')))
  dialog.querySelector<HTMLButtonElement>('[data-tutorial=back]')!.disabled = index === 0
  const next = dialog.querySelector<HTMLButtonElement>('[data-tutorial=next]')!, pause = dialog.querySelector<HTMLButtonElement>('[data-tutorial=pause]')!
  next.textContent = last ? 'Play' : 'Next'
  next.classList.remove('can')
  pause.disabled = false
  try {
    await wait(400)
    await act()
    await wait(reading)
    // Scenes wait here, so that nobody is hurried.
    next.classList.add('can')
    pause.disabled = true
  } catch (e) {
    if (e !== STOP) throw e
    if (mine === run) run++
  }
}

function command(what: string) {
  if (what === 'close' || (what === 'next' && current === SCENES.length - 1)) dialog.close()
  else if (what === 'pause') freeze(!paused)
  else if (what === 'replay') play(current)
  else if (what === 'back') { if (current) play(current - 1) }
  else play(what === 'next' ? current + 1 : Number(what))
}

/** Opens the tutorial from the start. `closed` is called when it goes away, however that happens. */
export function openTutorial(closed: () => void) {
  if (dialog.open) return
  dialog.innerHTML = `<div class="stage board" inert aria-hidden="true"></div>
    <div class="explain"><header><h2 id="tutorial-title"></h2><button data-tutorial="close">Close</button></header>
      <div class="hud" aria-hidden="true">You have <b><span class="scrap-count">0</span>${SCRAP}</b> <b><span class="energy-count">0</span>${ENERGY}</b></div>
      <ol class="steps" aria-live="polite"></ol><div class="prop" inert aria-hidden="true"></div>
      <div class="dots">${SCENES.map((x, i) => `<button data-tutorial="${i}" title="${x.title}" aria-label="${i + 1}: ${x.title}"></button>`).join('')}</div>
      <div class="buttons"><button data-tutorial="back">Back</button><button data-tutorial="pause">Pause</button><button data-tutorial="replay">Replay</button><button class="main" data-tutorial="next">Next</button></div></div>
    <div class="effects" aria-hidden="true"><svg class="pointer" viewBox="0 0 16 20"><path d="M1 1v14l3.6-3.2L7 18l2.8-1.2-2.4-5.6H13z"/></svg></div>`
  const get = (selector: string) => dialog.querySelector<HTMLElement>(selector)!
  stage = get('.stage'); steps = get('.steps'); prop = get('.prop'); layer = get('.effects')
  cursor = document.createElement('div')
  cursor.className = 'mouse'
  cursor.append(get('.pointer'))
  dialog.onclick = ev => {
    const b = (ev.target as Element).closest<HTMLElement>('[data-tutorial]')
    if (b) command(b.dataset.tutorial!)
  }
  dialog.onkeydown = ev => {
    // Keeps the game underneath from reacting too.
    ev.stopPropagation()
    if (ev.key === 'ArrowRight' && current < SCENES.length - 1) play(current + 1)
    if (ev.key === 'ArrowLeft' && current) play(current - 1)
  }
  dialog.onclose = () => { run++; dialog.replaceChildren(); closed() }
  dialog.showModal()
  get('[data-tutorial=next]').focus()
  play(0)
}
