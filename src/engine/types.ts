export type CardType = 'generator' | 'torso' | 'legs' | 'weapon' | 'event' | 'scrap'
export type Pattern = 'line' | 'radius' | 'arc'

interface Base { id: string; name: string; recycle: number; text: string }
export interface GeneratorCard extends Base { type: 'generator'; cost: number; energy: number }
export interface TorsoCard extends Base { type: 'torso'; cost: number; durability: number }
export interface LegsCard extends Base { type: 'legs'; cost: number; durability: number; move: number }
export interface WeaponCard extends Base {
  type: 'weapon'; cost: number; energyCost: number
  /** How many dice to roll, and how many sides each has. */
  dice: number; die: number
  pattern: Pattern; minRange: number; range: number
}
export type Effect =
  | { type: 'gainScrap' | 'gainEnergy' | 'damage' | 'repair' | 'extraMove' | 'extraDice' | 'stealScrap' | 'draw'; amount: number }
  | { type: 'disable'; rounds: number }
export interface EventCard extends Base { type: 'event'; scrapCost: number; energyCost: number; effects: Effect[] }
export interface ScrapCard extends Base { type: 'scrap' }
export type Card = GeneratorCard | TorsoCard | LegsCard | WeaponCard | EventCard | ScrapCard

export interface Pos { x: number; y: number }
export interface Rect extends Pos { w: number; h: number }

export type SectionId = 'main' | 'left' | 'right'
/** Cards are stored in state by id, so the whole state is plain JSON. */
export interface Mount { card: string; fired: boolean; disabledUntil: number }
export interface Section { id: SectionId; damage: number; generators: string[]; weapons: Mount[] }
export interface Scrapper {
  bay: number; torso: string; legs: string; weapon: Mount | null
  damage: number; pos: Pos | null; attacked: boolean
}
export interface Worker {
  id: number; pos: Pos | null
  /** Heaps this worker has dug in this round. */
  dug: number[]
}
export interface Player {
  scrap: number; energy: number; hand: string[]
  sections: Section[]
  /** Garage sections that have been destroyed. They can never be built again. */
  lost: SectionId[]
  scrappers: Scrapper[]; workers: Worker[]
  extraMove: number; extraDice: number
}
export interface Heap extends Pos { cards: string[] }
export interface LogEntry { round: number; player: number | null; text: string; dice?: number[]; die?: number }

export interface GameState {
  seed: number; rng: number; round: number
  starter: number; current: number; passes: number
  phase: 'action' | 'dig' | 'over'
  /** Cards revealed by a dig, waiting for the current player to pick one. */
  pending: { heap: number; cards: string[] } | null
  winner: number | null
  /** Times that new scrap has been dropped into the junkyard. */
  drops: number
  heaps: Heap[]; players: Player[]; log: LogEntry[]
}

export type UnitRef = { kind: 'worker'; id: number } | { kind: 'scrapper'; bay: number }
export type MountRef = { kind: 'scrapper'; bay: number } | { kind: 'section'; id: SectionId; slot: number }
export type Holder = { kind: 'scrapper'; bay: number } | { kind: 'section'; id: SectionId }
export type Target = UnitRef | { kind: 'section'; id: SectionId }
export type EventTarget = Target | { kind: 'mount'; mount: MountRef } | { kind: 'heap'; heap: number }

export type Action =
  | { type: 'pass' }
  | { type: 'move'; unit: UnitRef; to: Pos }
  | { type: 'dig'; worker: number; heap: number }
  | { type: 'choose'; index: number }
  | { type: 'build'; torso: string; legs: string; bay: number }
  | { type: 'generator'; card: string; section: SectionId }
  | { type: 'expand'; side: 'left' | 'right' }
  | { type: 'attach'; card: string; to: Holder }
  | { type: 'attack'; source: MountRef; melee: boolean; target: Target }
  | { type: 'event'; card: string; target: EventTarget | null }
  | { type: 'recycle'; card: string }
