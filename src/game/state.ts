import { COMMAND_CELL, type Point, type Site } from './board';
import { BUILD_TICKS, DAY, ORES, type Kind, type Ore } from './content';
import { contractsOf, FALLING_BELT, OPEN_BELT, type ContractDef, type ContractId } from './contracts';
import type { OwnedState } from './owned';
import type { PatchesState } from './patches';
import type { ConditionId, Rules } from './rules';
import type { CaptainId } from '../story/captains';
import type { Rival } from '../story/types';
import type { BarrageState, Warhead } from './barrage';
import type { BeltState } from './belt';
import type { BurnState } from './burn';
import type { CourtState } from './court';
import type { CrisisState } from './crisis';
import type { SidesState } from './sides';
import type { FindsState } from './finds';
import type { FleetState } from './fleet';
import type { Hull, Part } from './hulls';
import type { HarbourState } from './harbour';
import type { JoiningState } from './joining';
import type { OrdersState } from './orders';
import type { PlansState } from './plans';
import type { QuickState } from './quick';
import type { RaidState } from './raid';
import type { RelationsState } from './relations';
import type { StormState } from './storm';
import type { Tale } from './tale';
import { isTide } from './tide';

export type { Rival };
export type Owner = 'us' | Rival;
/** Whose a ship or a missile is. Helion holds no rock, but can send ships. */
export type Side = Owner | 'helion';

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
  /** It cost nothing, so it pays nothing back. */
  readonly gift?: true;
  /** The player has shut it, and it needs nothing. Only in one of the belts after the new story. */
  shut?: true;
}

export interface Ship extends Point {
  readonly id: number;
  readonly side: Side;
  /** Its stats are in hulls.ts. */
  readonly hull: Hull;
  /** Late Fee, whatever its hull. There is never more than one over a rock. */
  readonly flagship: boolean;
  /** Whose ship it is, when it flies for us but is not ours. */
  readonly colours?: Side;
  heading: number;
  speed: number;
  hp: number;
  cool: number;
  volleys: number;
  /** `form` keeps its place in the formation. `dying` is only for a ship too big to go down at once. */
  mode: 'form' | 'attack' | 'away' | 'leave' | 'dying';
  /** The cell of the building it is going for, or the ship where there is no war yet. */
  target: number | null;
  /** Ticks left of flying straight on after a pass. */
  coast: number;

  // From here on, only war.ts and contempt.ts use it.
  readonly parts: readonly Part[];
  /** Its hull when it was whole. */
  readonly most: number;
  /** What its shield can still take, and the ticks until that comes back. */
  shield: number;
  rest: number;
  /** How often it can still fire its racks in this battle. */
  racks: number;
  /** Radians it turned in the last tick, so that every curve starts and ends gently. */
  spin: number;
  /** The ship it is after. */
  foe: number | null;
  /** Where it is heading between two attacks. */
  way: Point;
  /** Ticks left of a broadside, from the first warning light to the last shot, and then of the vents standing open. */
  charge: number;
  vent: number;
}

/** A small missile from a ship's rack. It hunts one ship. */
export interface Rocket extends Point {
  readonly id: number;
  readonly side: Side;
  foe: number | null;
  heading: number;
  speed: number;
  /** Ticks since it left the rack, below nought while it waits its turn. */
  age: number;
}

/** A missile over a rock. barrage.ts flies it, and turrets shoot at it as they do at ships. */
export interface Missile extends Point {
  readonly id: number;
  readonly side: Side;
  readonly warhead: Warhead;
  /** The cell it comes down on. */
  readonly target: number;
  heading: number;
  /** How far above the ground it is. */
  high: number;
  hp: number;
  /** The barrage it belongs to. */
  readonly salvo: number;
  /** Where it came into sight, and how far its path bends to one side. */
  readonly start: Point;
  readonly bend: number;
  /** Ticks since then, below nought while it waits its turn, and how many it takes to come down. */
  age: number;
  readonly life: number;
}

/** A round in the air. Points are in the picture, so that it leaves the barrel and lands on the target. */
export interface Shot {
  readonly side: Side;
  /** What fired it, for how it looks. */
  readonly kind: 'turret' | 'ship' | 'slug';
  /** Whether it is meant for something in the air, and not for a building. */
  readonly sky: boolean;
  readonly damage: number;
  readonly from: Point;
  readonly to: Point;
  /** The id of a ship or missile when it is meant for the sky, and a cell when not. NOBODY when it will miss. */
  readonly target: number;
  readonly life: number;
  age: number;
}

/** What a round that will miss is meant for. No ship ever has this id. */
export const NOBODY = 0;

export interface Price {
  /** Today's price as a share of the usual one. */
  level: number;
  history: number[];
}

/** One inhabited rock, and the sky above it. */
export interface Colony {
  /** Which rock on the belt map this is. Anvil is 0. */
  readonly rock: number;
  owner: Owner;
  site: Site;
  people: number;
  stores: Record<Ore, number>;
  buildings: Building[];
  /** Ticks the colony has gone without enough air or water. */
  short: number;
  /** The tick each hired tank runs dry. */
  tanks: { air: number; water: number };
  alert: boolean;
  /** The tick until which people pay half their rent, over a red alert. */
  crossUntil: number;
  /** Ticks each seam has been dug while mines dig double, under its cell. It runs dry in the end. */
  worn: Partial<Record<number, number>>;
  /** The ship every turret should shoot first. */
  focus: number | null;
  ships: Ship[];
  shots: Shot[];
  missiles: Missile[];
  rockets: Rocket[];
}

/** What each system keeps for itself. */
export interface Slices {
  plans: PlansState;
  raid: RaidState;
  belt: BeltState;
  orders: OrdersState;
  relations: RelationsState;
  fleet: FleetState;
  barrage: BarrageState;
  burn: BurnState;
  finds: FindsState;
  quick: QuickState;
  crisis: CrisisState;
  sides: SidesState;
  court: CourtState;
  patches: PatchesState;
  owned: OwnedState;
  joining: JoiningState;
  harbour: HarbourState;
  storm: StormState;
}

export interface GameState extends Slices {
  readonly version: 2;
  readonly mode: 'contract' | 'quick';
  readonly contract: ContractId;
  readonly seed: number;
  /** What has been settled in the new story. Null all through a charter of the old one, and in the open belt. */
  tale: Tale | null;
  /** Who the captain is and what the sky is like, for the picture and for whoever calls. What they change is in `rules`. */
  readonly captain: CaptainId | null;
  readonly condition: ConditionId | null;
  /** Only the open belt changes them while a game goes on. */
  rules: Rules;
  rng: number;
  tick: number;
  nextId: number;
  credits: number;
  shipped: number;
  shippedOf: Record<Ore, number>;
  prices: Record<Ore, Price>;
  loan: { taken: boolean; owed: number };
  /** Upkeep that we owe Helion. */
  tab: number;
  /** The tab has been full and is not down to half yet, and unpaid people are cross. */
  crewUnpaid: boolean;
  /** Every inhabited rock, ours and theirs. The first is always Anvil. */
  rocks: [Colony, ...Colony[]];
  result: 'won' | 'lost' | null;
}

export function newBuilding(id: number, kind: Kind, cell: number, built = 0): Building {
  return { id, kind, cell, built, hurt: false, on: built >= BUILD_TICKS, aim: Math.PI / 2, cool: 0, dug: 0, hits: 0, restUntil: 0 };
}

export const each = <T>(make: () => T): Record<Ore, T> =>
  Object.fromEntries(ORES.map((ore) => [ore, make()])) as Record<Ore, T>;

/** A rock with nothing on it but its command centre, whose id is `command`. */
export function newColony(rock: number, owner: Owner, site: Site, people: number, command: number): Colony {
  return {
    rock, owner, site, people, stores: each(() => 0), buildings: [newBuilding(command, 'command', COMMAND_CELL, BUILD_TICKS)],
    short: 0, tanks: { air: 0, water: 0 }, alert: false, crossUntil: 0, worn: {}, focus: null, ships: [], shots: [], missiles: [], rockets: [],
  };
}

export const contractOf = (state: GameState): ContractDef => (state.mode === 'quick' ? (isTide(state) ? FALLING_BELT : OPEN_BELT) : contractsOf(state.tale)[state.contract]);
/** Whoever has got as far as the courthouse, or in the new story as far as the choice, is in time, and nobody counts the days after that. */
export const lastDay = (state: GameState): number => Math.round(contractOf(state).deadline * state.rules.deadline);
export const deadlineOf = (state: GameState): number => (state.court.phase === 'way' && !state.court.reached && state.storm.phase === 'shut' && state.harbour.phase === 'away' ? lastDay(state) : Infinity);
/** Days are counted from 1. */
export const dayOf = (state: GameState): number => Math.floor(state.tick / DAY) + 1;
export const colonyAt = (state: GameState, rock: number): Colony | undefined => state.rocks.find((colony) => colony.rock === rock);
export const finished = (building: Building): boolean => building.built >= BUILD_TICKS;
export const at = (colony: Colony, cell: number): Building | undefined => colony.buildings.find((b) => b.cell === cell);
/** Whether a ship or missile above a rock has come to attack it. */
export const isEnemy = (colony: Colony, thing: { readonly side: Side }): boolean => thing.side !== colony.owner;
export const underAttack = (colony: Colony): boolean => colony.ships.some((ship) => isEnemy(colony, ship));
