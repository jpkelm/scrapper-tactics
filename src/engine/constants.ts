/** The numbers behind rules.md. Keep the two in step. */
export const BOARD = 12
export const GARAGE_DEPTH = 3
export const HEAP_COUNT = 5
export const HAND_SIZE = 4
export const MAX_HAND = 8
export const WORKERS = 3
export const DIG_DEPTH = 3

/** What the testing cheat gives every player. */
export const CHEAT = { scrap: 20, energy: 10 }

export const START_SCRAP = 3
export const START_GENERATORS = ['stock-generator']

export const MAIN = { durability: 30, generatorSlots: 4, weaponSlots: 2 }
export const EXPANSION = { cost: 3, durability: 8, generatorSlots: 2, weaponSlots: 1 }

export const WORKER_DURABILITY = 1
export const WORKER_MOVE = 3
/** Energy for each stretch of movement: 3 squares for a worker, or a scrapper's legs. */
export const MOVE_COST = 1
export const DIG_COST = 1

/** Kinds of dice that weapons may use, by number of sides. */
export const DICE = [4, 6, 10, 12]
export const MELEE_COST = 1
export const MELEE_DAMAGE = 2
