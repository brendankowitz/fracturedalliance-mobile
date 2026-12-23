/**
 * The systems, in the order they take their turn. Each is one file with its own slice of the state, its own commands
 * and its own events. A later one can read in `events` what the ones before it did in the same tick.
 */
import type { Effect } from '../story/types';
import { barrage, type BarrageCommand, type BarrageEvent } from './barrage';
import { belt, type BeltCommand, type BeltEvent } from './belt';
import { burn, type BurnCommand, type BurnEvent } from './burn';
import type { Check } from './check';
import { colony, type ColonyCommand, type ColonyEvent } from './colony';
import { crisis, type CrisisCommand, type CrisisEvent } from './crisis';
import { finds, type FindsCommand, type FindsEvent } from './finds';
import { fleet, type FleetCommand, type FleetEvent } from './fleet';
import { orders, type OrdersCommand, type OrdersEvent } from './orders';
import { quick, type QuickCommand, type QuickEvent } from './quick';
import { raid, type RaidCommand, type RaidEvent } from './raid';
import { relations, type RelationsCommand, type RelationsEvent } from './relations';
import type { GameState, Slices } from './state';
import { trade, type TradeCommand, type TradeEvent } from './trade';

/** Something a reply or a find brings or costs. The system that owns the thing it changes carries it out. */
export interface EffectCommand { readonly type: 'effect'; readonly rock: number; readonly effect: Effect }

interface Commands {
  any: EffectCommand;
  colony: ColonyCommand;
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
}
/** Whatever acts on a rock says which, in `rock`. */
export type Command = Commands[keyof Commands];

interface Events {
  any: { readonly type: 'day' | 'won' | 'lost' } | EffectCommand;
  colony: ColonyEvent;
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
}
/** Whatever happens on a rock says which, in `rock`. */
export type GameEvent = Events[keyof Events];

export interface System {
  /** Its slice, and what must be true of it in a save. */
  readonly slice?: { readonly name: keyof Slices; readonly whole: Check };
  /** Adds its slice to a new game. */
  start(state: GameState): void;
  /** Returns whether the command was one of its own, even when it had to refuse it. */
  apply(state: GameState, command: Command, events: GameEvent[]): boolean;
  /** One tick. */
  step(state: GameState, events: GameEvent[]): void;
}

export const SYSTEMS: readonly System[] = [colony, trade, raid, belt, orders, relations, fleet, barrage, burn, finds, quick, crisis];
