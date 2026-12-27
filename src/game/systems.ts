/**
 * The systems, in the order they take their turn. The belt comes before raids and fleets, so that whatever arrives
 * can act in the same tick. Each is one file with its own slice of the state, its own commands
 * and its own events. A later one can read in `events` what the ones before it did in the same tick.
 */
import type { Effect } from '../story/types';
import { barrage, type BarrageCommand, type BarrageEvent } from './barrage';
import { belt, type BeltCommand, type BeltEvent } from './belt';
import { burn, type BurnCommand, type BurnEvent } from './burn';
import type { Carry } from './carry';
import type { Check } from './check';
import { colony, type ColonyCommand, type ColonyEvent } from './colony';
import { court, type CourtCommand, type CourtEvent } from './court';
import { crisis, type CrisisCommand, type CrisisEvent } from './crisis';
import { finds, type FindsCommand, type FindsEvent } from './finds';
import { fleet, type FleetCommand, type FleetEvent } from './fleet';
import { joining, type JoiningCommand, type JoiningEvent } from './joining';
import { harbour, type HarbourCommand, type HarbourEvent } from './harbour';
import type { JourneyEvent } from './journeys';
import { line, type LineCommand, type LineEvent } from './line';
import { orders, type OrdersCommand, type OrdersEvent } from './orders';
import { owned, type OwnedCommand, type OwnedEvent } from './owned';
import { patches, type PatchesCommand, type PatchesEvent } from './patches';
import { plans, type PlansCommand, type PlansEvent } from './plans';
import { quick, type QuickCommand, type QuickEvent } from './quick';
import { raid, type RaidCommand, type RaidEvent } from './raid';
import { relations, type RelationsCommand, type RelationsEvent } from './relations';
import { sides, type SidesCommand, type SidesEvent } from './sides';
import type { GameState, Slices } from './state';
import { storm, type StormCommand, type StormEvent } from './storm';
import { trade, type TradeCommand, type TradeEvent } from './trade';

/** Something a reply or a find brings or costs. The system that owns the thing it changes carries it out. */
export interface EffectCommand { readonly type: 'effect'; readonly rock: number; readonly effect: Effect }

interface Commands {
  any: EffectCommand;
  colony: ColonyCommand;
  plans: PlansCommand;
  trade: TradeCommand;
  raid: RaidCommand;
  belt: BeltCommand;
  orders: OrdersCommand;
  relations: RelationsCommand;
  fleet: FleetCommand;
  barrage: BarrageCommand;
  burn: BurnCommand;
  finds: FindsCommand;
  quick: QuickCommand;
  crisis: CrisisCommand;
  sides: SidesCommand;
  court: CourtCommand;
  joining: JoiningCommand;
  harbour: HarbourCommand;
  patches: PatchesCommand;
  owned: OwnedCommand;
  storm: StormCommand;
  line: LineCommand;
}
/** Whatever acts on a rock says which, in `rock`. */
export type Command = Commands[keyof Commands];

interface Events {
  any: { readonly type: 'day' | 'won' | 'lost' } | EffectCommand;
  journeys: JourneyEvent;
  colony: ColonyEvent;
  plans: PlansEvent;
  trade: TradeEvent;
  raid: RaidEvent;
  belt: BeltEvent;
  orders: OrdersEvent;
  relations: RelationsEvent;
  fleet: FleetEvent;
  barrage: BarrageEvent;
  burn: BurnEvent;
  finds: FindsEvent;
  quick: QuickEvent;
  crisis: CrisisEvent;
  sides: SidesEvent;
  court: CourtEvent;
  joining: JoiningEvent;
  harbour: HarbourEvent;
  patches: PatchesEvent;
  owned: OwnedEvent;
  storm: StormEvent;
  line: LineEvent;
}
/** Whatever happens on a rock says which, in `rock`. */
export type GameEvent = Events[keyof Events];

interface SliceOf<Name extends keyof Slices> {
  readonly name: Name;
  readonly whole: Check;
  /** For each list in it, what a field of an entry is when an older save has not got it. */
  readonly entries?: Readonly<Record<string, object>>;
}

export interface System {
  /** Its slice, and what must be true of it in a save. */
  readonly slice?: SliceOf<keyof Slices>;
  /** Adds its slice to a new game. */
  start(state: GameState): void;
  /** Returns whether the command was one of its own, even when it had to refuse it. */
  apply(state: GameState, command: Command, events: GameEvent[]): boolean;
  /** Takes its part of what the last contract left behind. Called once every system has started. */
  carryIn?(state: GameState, carry: Carry): void;
  /** Gives its part for the next contract, when this one is won. */
  carryOut?(state: GameState): Partial<Carry>;
  /** One tick. `events` holds what the systems before it did in the same tick, but nothing that commands did. */
  step(state: GameState, events: GameEvent[]): void;
}

/** Relations come last, so that they see everything the others did to a rival in the same tick. */
export const SYSTEMS: readonly System[] = [colony, trade, plans, belt, raid, orders, fleet, barrage, burn, finds, quick, crisis, sides, court, storm, joining, harbour, line, patches, owned, relations];
