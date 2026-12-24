/** The hauler, what it pays, what it brings, and the one loan. It only ever lands on Anvil. */
import { fillTank, roomIn, supply } from './colony';
import { DAY, HAULER, LOAN, ORE, ORES, PRICE_RETURN, RESERVE_DAYS, SALE_DROP, TANK, type Ore } from './content';
import { createRng } from './rng';
import { colonyAt, type Colony, type GameState } from './state';
import type { Command, GameEvent, System } from './systems';

export type TradeCommand =
  | { readonly type: 'load'; readonly rock: number; readonly ore: Ore; readonly crates: number }
  | { readonly type: 'tank'; readonly rock: number; readonly of: 'air' | 'water' }
  | { readonly type: 'loan' };

export type TradeEvent =
  | { readonly type: 'sold'; readonly rock: number; readonly ore: Ore; readonly credits: number }
  | { readonly type: 'bought'; readonly rock: number }
  | { readonly type: 'docked' | 'undocked' | 'loan' }
  | { readonly type: 'movedIn' | 'left'; readonly rock: number; readonly people: number };

export interface HaulerClock {
  readonly docked: boolean;
  /** Ticks since it docked, or until it does. */
  readonly ticks: number;
  /** Ticks since the last one left. Only means something once one has. */
  readonly sinceLeft: number;
}
/** Ticks since it was last due at the dock. */
const sinceDue = (state: GameState): number => (state.tick - (HAULER.first - 1) * DAY) % (state.rules.haulerEvery * DAY);
export function hauler(state: GameState): HaulerClock {
  const every = state.rules.haulerEvery * DAY, stays = state.rules.haulerStays * DAY, t = state.tick - (HAULER.first - 1) * DAY;
  if (t < 0) return { docked: false, ticks: -t, sinceLeft: Infinity };
  const k = sinceDue(state), start = state.tick - k, { away } = state.fleet, usual = k < stays ? { docked: true, ticks: k, sinceLeft: Infinity } : { docked: false, ticks: every - k, sinceLeft: k - stays };
  if (away === null || away.from >= start + stays) return usual;
  // It keeps out of a battle. If one starts while it is on its way in, it goes straight out again.
  const from = Math.max(away.from, start), back = away.back ?? Infinity;
  if (state.tick < from) return { docked: false, ticks: from - state.tick, sinceLeft: Infinity };
  if (state.tick >= back) return back <= start || k >= stays ? usual : { ...usual, ticks: state.tick - back };
  return { docked: false, ticks: back < start + stays ? back - state.tick : every - k, sinceLeft: state.tick - from };
}
/** Whether crates can be loaded from this rock now. */
export const canLoad = (state: GameState, colony: Colony): boolean => colony === state.rocks[0] && hauler(state).docked;

export const priceOf = (state: GameState, ore: Ore): number => ORE[ore].price * state.prices[ore].level;
export const canBorrow = (state: GameState): boolean => !state.loan.taken && state.credits < LOAN.below;

function sell(state: GameState, colony: Colony, ore: Ore, crates: number, events: GameEvent[]): void {
  const { unpaidEvery } = state.rules;
  for (let n = Math.min(crates, colony.stores[ore]); n > 0; n -= 1) {
    const owed = state.loan.owed > 0, unpaid = owed || (unpaidEvery > 0 && (state.shipped + 1) % unpaidEvery === 0);
    const credits = unpaid ? 0 : priceOf(state, ore);
    if (owed) state.loan.owed -= 1;
    if (!unpaid) state.prices[ore].level *= SALE_DROP;
    colony.stores[ore] -= 1;
    state.credits += credits;
    state.shipped += 1;
    state.shippedOf[ore] += 1;
    events.push({ type: 'sold', rock: colony.rock, ore, credits });
  }
}

function apply(state: GameState, command: Command, events: GameEvent[]): boolean {
  if (command.type === 'loan') {
    if (!canBorrow(state)) return true;
    state.credits += LOAN.credits;
    state.loan = { taken: true, owed: LOAN.crates };
    events.push({ type: 'loan' });
    return true;
  }
  if (command.type !== 'load' && command.type !== 'tank') return false;
  const colony = colonyAt(state, command.rock);
  if (colony === undefined || !canLoad(state, colony)) return true;
  if (command.type === 'load') sell(state, colony, command.ore, command.crates, events);
  else if (state.credits >= TANK.cost) {
    state.credits -= TANK.cost;
    fillTank(state, colony, command.of);
    events.push({ type: 'bought', rock: colony.rock });
  }
  return true;
}

function driftPrices(state: GameState): void {
  const rng = createRng(state.rng);
  for (const ore of ORES) {
    const price = state.prices[ore];
    price.level += (1 - price.level) * PRICE_RETURN + (rng.next() * 2 - 1) * ORE[ore].drift;
    price.level = Math.max(0.4, Math.min(1.7, price.level));
    price.history = [...price.history.slice(-19), price.level];
  }
  state.rng = rng.state;
}

function step(state: GameState, events: GameEvent[]): void {
  if (state.tick % DAY === 0) driftPrices(state);
  const clock = hauler(state), [anvil] = state.rocks, s = supply(state, anvil), { rock } = anvil;
  if (clock.docked && clock.ticks === 0) {
    events.push({ type: 'docked' });
    // Everybody got off the first time, if it is only back from waiting out a battle.
    const { away } = state.fleet, again = away !== null && away.back === state.tick && away.from > state.tick - sinceDue(state);
    const people = again ? 0 : Math.min(state.rules.seats, Math.max(0, roomIn(s) - anvil.people));
    if (people > 0) { anvil.people += people; events.push({ type: 'movedIn', rock, people }); }
  } else if (!clock.docked && clock.sinceLeft === 0) {
    events.push({ type: 'undocked' });
    const people = anvil.people - Math.min(s.air, s.water);
    if (people > 0 && anvil.short >= RESERVE_DAYS * DAY) {
      anvil.people -= people;
      anvil.short = 0;
      events.push({ type: 'left', rock, people });
    }
  }
}

export const trade: System = { start: () => undefined, apply, step };
