/** The title screen, shown before the first game starts. */
import { heapArt } from './heap'
import { mechArt, workerArt } from './robots'
import { COLORS, PAINT } from './teams'

/** `seed` is the game named in the page's address, if there is one. */
export function splash(seed: number | null): string {
  const crowd = COLORS.map((color, i) => `<div class="crew-shot" style="--u:${PAINT[color]};--i:${i}">
      <div class="bot">${mechArt(color, i % 2 === 1)}</div><div class="bot small">${workerArt(color)}</div></div>`).join('')
  return `<div class="splash"><div class="title"><h1>Scrapper Tactics</h1>
      <p>Dig through the junkyard, build a squad of scrappers, and wreck the other garage before they wreck yours.</p></div>
    <div class="line-up" aria-hidden="true"><div class="pile">${heapArt(0, 19)}</div>${crowd}<div class="pile">${heapArt(1, 19)}</div></div>
    <div class="start"><button class="main" data-do="start">New game</button><button data-do="help">How to play</button>
      ${seed ? `<button class="resume" data-do="seeded" title="Starts this game from the beginning, with the same heaps, cards and colors">Play game #${seed}</button>` : ''}</div></div>`
}
