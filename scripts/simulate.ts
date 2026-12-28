import { spawn } from 'node:child_process'
import { availableParallelism } from 'node:os'
/** Plays computer-vs-computer games. Usage: npm run simulate -- [games] [first seed] */
import { chooseAction } from '../src/ai/ai'
import { DECK, getCard } from '../src/engine/cards'
import { BOARD } from '../src/engine/constants'
import { applyAction, scrapperDurability, sectionSpec } from '../src/engine/rules'
import { newGame } from '../src/engine/setup'
import type { GameState } from '../src/engine/types'

const MAX_ROUNDS = 100

/** Throws if a state could not happen in a real game. */
function check(s: GameState) {
  const cards = [
    ...s.heaps.flatMap(h => h.cards), ...(s.pending?.cards ?? []),
    ...s.players.flatMap(p => [
      ...p.hand, ...p.sections.flatMap(x => [...x.generators, ...x.weapons.map(m => m.card)]),
      ...p.scrappers.flatMap(c => [c.torso, c.legs, ...(c.weapon ? [c.weapon.card] : [])]),
    ]),
  ].filter(id => !id.startsWith('stock-'))
  if (new Set(cards).size !== cards.length || cards.length > DECK.length) throw new Error('duplicated card')
  const grid = new Set<number>()
  const put = (x: number, y: number, n: number) => {
    for (let j = y; j < y + n; j++) for (let i = x; i < x + n; i++) {
      const k = j * BOARD + i
      if (i < 0 || j < 0 || i >= BOARD || j >= BOARD || grid.has(k)) throw new Error(`overlap or off board at ${i},${j}`)
      grid.add(k)
    }
  }
  s.heaps.forEach(h => put(h.x, h.y, 2))
  for (const p of s.players) {
    if (p.scrap < 0 || p.energy < 0) throw new Error('negative resources')
    p.workers.forEach(w => w.pos && put(w.pos.x, w.pos.y, 1))
    p.scrappers.forEach(c => { c.pos && put(c.pos.x, c.pos.y, 2); if (c.damage >= scrapperDurability(c)) throw new Error('undead scrapper') })
    p.sections.forEach(x => {
      const spec = sectionSpec(x.id)
      if (x.damage >= spec.durability || x.generators.length > spec.generatorSlots || x.weapons.length > spec.weaponSlots) throw new Error('bad section')
    })
  }
}

interface Result { seed: number; rounds: number; winner: number | null; starter: number; actions: Record<string, number>; weapons: Record<string, number> }

function play(seed: number): Result {
  let s = newGame(seed)
  const r: Result = { seed, rounds: 0, winner: null, starter: s.starter, actions: {}, weapons: {} }
  while (s.phase !== 'over' && s.round <= MAX_ROUNDS) {
    const a = chooseAction(s)
    r.actions[a.type] = (r.actions[a.type] ?? 0) + 1
    if (a.type === 'attach') r.weapons[getCard(a.card).name] = (r.weapons[getCard(a.card).name] ?? 0) + 1
    s = applyAction(s, a)
    try { check(s) } catch (e) { throw new Error(`seed ${seed}, round ${s.round}, after ${JSON.stringify(a)}: ${(e as Error).message}`) }
  }
  return { ...r, rounds: s.round, winner: s.winner }
}

/** Runs this script again for a share of the seeds. */
function runShare(seeds: number[]): Promise<Result[]> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [...process.execArgv, process.argv[1], '--seeds', seeds.join()], { stdio: ['ignore', 'pipe', 'inherit'] })
    let out = ''
    child.stdout.on('data', d => { out += d })
    child.on('error', reject)
    child.on('close', code => (code === 0 ? resolve(JSON.parse(out)) : reject(new Error(`a simulation process failed (exit ${code})`))))
  })
}

if (process.argv[2] === '--seeds') {
  process.stdout.write(JSON.stringify(process.argv[3].split(',').map(n => play(Number(n)))))
} else {
  const games = Number(process.argv[2] ?? 200), first = Number(process.argv[3] ?? 1)
  const began = Date.now()
  // Leave half the cores free for whatever else the computer is doing.
  const shares: number[][] = Array.from({ length: Math.min(games, Math.max(1, availableParallelism() >> 1)) }, () => [])
  for (let i = 0; i < games; i++) shares[i % shares.length].push(first + i)
  const all = (await Promise.all(shares.map(runShare))).flat()

  const done = all.filter(r => r.winner !== null).sort((a, b) => a.rounds - b.rounds)
  const stalled = all.filter(r => r.winner === null).map(r => r.seed).sort((a, b) => a - b)
  const pct = (n: number) => `${((100 * n) / Math.max(1, done.length)).toFixed(1)}%`
  const sum = (pick: (r: Result) => Record<string, number>) => {
    const t: Record<string, number> = {}
    for (const r of all) for (const [k, v] of Object.entries(pick(r))) t[k] = (t[k] ?? 0) + v
    return t
  }
  console.log(`${games} games in ${((Date.now() - began) / 1000).toFixed(1)}s`)
  console.log(`Finished: ${done.length}. Stalled after ${MAX_ROUNDS} rounds: ${stalled.length}${stalled.length ? ` (seeds ${stalled.slice(0, 10).join(', ')})` : ''}`)
  if (done.length) console.log(`Rounds: shortest ${done[0].rounds}, median ${done[done.length >> 1].rounds}, 90th percentile ${done[Math.floor(done.length * 0.9)].rounds}, longest ${done.at(-1)!.rounds}`)
  console.log(`First player wins ${pct(done.filter(r => r.winner === r.starter).length)}. Bottom garage wins ${pct(done.filter(r => r.winner === 0).length)}`)
  console.log('Actions per game:', Object.fromEntries(Object.entries(sum(r => r.actions)).map(([k, v]) => [k, +(v / games).toFixed(1)])))
  console.log('Weapons attached:', Object.entries(sum(r => r.weapons)).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', '))
}
