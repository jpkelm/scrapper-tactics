# Scrapper Tactics simulator

Play Scrapper Tactics in the browser against a computer opponent. The tabletop rules are in [rules.md](rules.md).

## Run it

Needs [Node.js](https://nodejs.org) 22 or later.

```
npm install
npm run dev
```

Then open the address it prints, usually http://localhost:5173.

| Command | What it does |
|---|---|
| `npm run dev` | Runs the game, reloading as you edit |
| `npm test` | Runs the tests |
| `npm run simulate -- 200` | Plays 200 computer-vs-computer games and reports length, stalls and win rates |
| `npm run build` | Type-checks and builds a deployable copy in `dist/` |

The number in the page address (`?seed=123`) sets the heaps, cards and dice, so sharing it shares the setup.

## Edit the cards

The 100 cards are in `data/cards.json`. The unlimited stock parts are in `data/stock.json`. Every card has `id` (unique), `name`, `type`, `recycle` and `text`, plus:

| Type | Fields |
|---|---|
| `generator` | `cost`, `energy` |
| `torso` | `cost`, `durability` |
| `legs` | `cost`, `durability`, `move` |
| `weapon` | `cost`, `energyCost`, `dice` (how many to roll), `die` (sides on each: 4, 6, 10 or 12), `pattern`, `minRange`, `range` |
| `event` | `scrapCost`, `energyCost`, `effects` |
| `scrap` | none |

- **Patterns:** `line` fires straight and is stopped by the first obstacle. `radius` and `arc` fire in any direction over obstacles; give arcs a `minRange` above 1. Range counts squares in cardinal steps, and touching is 1.
- **Effects:** `gainScrap`, `gainEnergy`, `damage`, `repair`, `extraMove`, `extraDice`, `stealScrap` and `draw` take an `amount`. `disable` takes `rounds`: how many rounds after this one the weapon stays off. An event can have several effects, but only one of `damage`, `repair`, `disable` and `draw`, because each needs a target.

A mistake in either file stops the game with a message naming the card and field. The tests expect exactly 100 cards in the current mix, so update `tests/cards.test.ts` if you change it.

## Change the rules

The simulator follows [rules.md](rules.md) for two players. Costs, durability, slots and other rule numbers are in `src/engine/constants.ts`; if you change one, update `rules.md` to match.

## Code

`src/engine` holds the rules, `src/ai` the computer opponent and `src/ui` the page. The page and the computer can only act through the engine's `legalActions` and `applyAction`.
