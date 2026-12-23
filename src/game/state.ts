import { COMMAND_CELL, dealSite, type Point, type Site } from './board';
import { BUILD_TICKS, CONTRACTS, DAY, ORES, START, type ContractDef, type ContractId, type Kind, type Ore } from './content';

export interface Building {
  readonly id: number;
  readonly kind: Kind;
  readonly cell: number;
  /** Ticks of building work done. */
  built: number;
  hurt: boolean;
  /** Has the power and workers it needs, and is whole. */
  on: boolean;
  /** Where a turret's barrels point, as a heading on the ground. */
  aim: number;
  /** Ticks until it can fire again. */
  cool: number;
  /** Part of a crate dug so far. */
  dug: number;
  /** Hits a shield has taken since it last rested, and the tick its rest ends. */
  hits: number;
  restUntil: number;
}

export interface Ship extends Point {
  readonly id: number;
  readonly side: 'kryll' | 'ours';
  heading: number;
  speed: number;
  hp: number;
  cool: number;
  volleys: number;
  mode: 'attack' | 'away' | 'leave';
  /** The building or ship it is going for. */
  target: number | null;
  /** Ticks left of flying straight on after a pass. */
  coast: number;
}

/** A round in the air. Points are in the picture, so that it leaves the barrel and lands on the target. */
export interface Shot {
  readonly side: 'kryll' | 'ours';
  readonly from: Point;
  readonly to: Point;
  /** A ship's id for our shots, a cell for theirs. */
  readonly target: number;
  readonly life: number;
  age: number;
}

export interface Price {
  /** Today's price as a share of the usual one. */
  level: number;
  history: number[];
}

export interface GameState {
  readonly version: 1;
  readonly contract: ContractId;
  readonly seed: number;
  readonly site: Site;
  rng: number;
  tick: number;
  nextId: number;
  credits: number;
  people: number;
  shipped: number;
  stores: Record<Ore, number>;
  prices: Record<Ore, Price>;
  buildings: Building[];
  /** Ticks the colony has gone without enough air or water. */
  short: number;
  /** The tick each hired tank runs dry. */
  tanks: { air: number; water: number };
  loan: { taken: boolean; owed: number };
  alert: boolean;
  /** The ship every turret should shoot first. */
  focus: number | null;
  raids: number;
  ships: Ship[];
  shots: Shot[];
  result: 'won' | 'lost' | null;
}

export type GameEvent =
  | { readonly type: 'placed' | 'built' | 'repaired' | 'scrapped'; readonly cell: number }
  | { readonly type: 'dug'; readonly cell: number; readonly ore: Ore }
  | { readonly type: 'sold'; readonly ore: Ore; readonly credits: number }
  | { readonly type: 'docked' | 'undocked' | 'raid' | 'raidOver' | 'won' | 'lost' | 'alert' | 'bought' | 'loan' | 'full' | 'day' | 'powerCut' }
  | { readonly type: 'arrived' | 'left'; readonly people: number }
  | { readonly type: 'fired'; readonly side: 'kryll' | 'ours'; readonly at: Point; readonly building: number | null }
  | { readonly type: 'hit' | 'destroyed' | 'shielded'; readonly cell: number; readonly at: Point }
  | { readonly type: 'shipHit' | 'shipDown'; readonly at: Point };

export function newBuilding(id: number, kind: Kind, cell: number, built = 0): Building {
  return { id, kind, cell, built, hurt: false, on: built >= BUILD_TICKS, aim: Math.PI / 2, cool: 0, dug: 0, hits: 0, restUntil: 0 };
}

const each = <T>(make: () => T): Record<Ore, T> =>
  Object.fromEntries(ORES.map((ore) => [ore, make()])) as Record<Ore, T>;

export function newGame(contract: ContractId, seed: number): GameState {
  return {
    version: 1, contract, seed, site: dealSite(seed), rng: (seed ^ 0x5eed) >>> 0,
    tick: 0, nextId: 2, credits: START.credits, people: START.people, shipped: 0,
    stores: each(() => 0), prices: each(() => ({ level: 1, history: [1] })),
    buildings: [newBuilding(1, 'command', COMMAND_CELL, BUILD_TICKS)],
    short: 0, tanks: { air: 0, water: 0 }, loan: { taken: false, owed: 0 },
    alert: false, focus: null, raids: 0, ships: [], shots: [], result: null,
  };
}

export const contractOf = (state: GameState): ContractDef => CONTRACTS[state.contract];
/** Days are counted from 1. */
export const dayOf = (state: GameState): number => Math.floor(state.tick / DAY) + 1;
export const finished = (building: Building): boolean => building.built >= BUILD_TICKS;
export const at = (state: GameState, cell: number): Building | undefined => state.buildings.find((b) => b.cell === cell);
