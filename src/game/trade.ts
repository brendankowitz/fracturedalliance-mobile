/** The hauler, what it pays, what it brings, and the one loan. It only ever lands on Anvil. */
import { fillTank, roomIn, stored, storeSize, supply } from './colony';
import { DAY, HAULER, LOAN, ODO, ORE, ORES, PRICE_RETURN, RESERVE_DAYS, RUSH, SALE_DROP, TANK, TIDE, type Ore } from './content';
import { flightLeft } from './move';
import { createRng } from './rng';
import { colonyAt, type Colony, type GameState } from './state';
import type { Command, GameEvent, System } from './systems';

export type TradeCommand =
  | { readonly type: 'load'; readonly rock: number; readonly ore: Ore; readonly crates: number }
  /** From Odo, in the open belt. */
  | { readonly type: 'buy'; readonly rock: number; readonly ore: Ore; readonly crates: number }
  | { readonly type: 'tank'; readonly rock: number; readonly of: 'air' | 'water' }
  | { readonly type: 'loan' };

export type TradeEvent =
  | { readonly type: 'sold'; readonly rock: number; readonly ore: Ore; readonly credits: number }
  | { readonly type: 'bought'; readonly rock: number }
  | { readonly type: 'boughtOre'; readonly rock: number; readonly ore: Ore; readonly crates: number }
  | { readonly type: 'docked' | 'undocked' | 'loan' }
  | { readonly type: 'movedIn' | 'left'; readonly rock: number; readonly people: number };

export interface HaulerClock {
  readonly docked: boolean;
  /** Ticks since it docked, or until it does. */
  readonly ticks: number;
  /** Ticks since the last one left. Only means something once one has. */
  readonly sinceLeft: number;
}
/** The number of the visit that is due now, whether the hauler has come or not. */
export function haulerVisit(state: GameState): number | null {
  const every = state.rules.haulerEvery * DAY, t = state.tick - (HAULER.first - 1) * DAY;
  return t >= 0 && t % every < state.rules.haulerStays * DAY ? Math.floor(t / every) : null;
}
/** How many visits come to nothing if we are under way from the next tick to this one. */
export function visitsUntil(state: GameState, tick: number): number {
  const begun = (at: number): number => Math.floor((at - (HAULER.first - 1) * DAY) / (state.rules.haulerEvery * DAY));
  return Math.max(-1, begun(tick)) - Math.max(-1, begun(state.tick));
}
export function hauler(state: GameState): HaulerClock {
  const every = state.rules.haulerEvery * DAY, stays = state.rules.haulerStays * DAY, t = state.tick - (HAULER.first - 1) * DAY, k = t < 0 ? t : t % every, visit = haulerVisit(state);
  const { flight, skipped } = state.burn;
  if (visit !== null && flight === null && skipped !== visit) return { docked: true, ticks: k, sinceLeft: Infinity };
  // It cannot land on a rock that is under way, and tries again at its next time.
  let next = t < 0 ? -t : every - k;
  for (const left = flightLeft(state); next <= left;) next += every;
  return { docked: false, ticks: next, sinceLeft: k < stays || (skipped !== null && skipped === Math.floor(t / every)) ? Infinity : k - stays };
}
/** Whether crates can be loaded from this rock now. */
export const canLoad = (state: GameState, colony: Colony): boolean => colony === state.rocks[0] && hauler(state).docked;
/** Whether Odo buys at any time. A captain can have him for a friend, until his command is broken. */
export const odoBuys = ({ rules, relations }: GameState): boolean => rules.sellToOdo && !relations.broken.includes('hollum');
/** Who takes crates here now. The hauler goes first, because it pays more. */
export const buyer = (state: GameState, colony: Colony): 'hauler' | 'odo' | null =>
  (canLoad(state, colony) ? 'hauler' : odoBuys(state) && colony === state.rocks[0] ? 'odo' : null);

export const priceOf = (state: GameState, ore: Ore): number => ORE[ore].price * state.prices[ore].level;
/** What a crate brings here now. Odo pays less than the hauler. */
export const paidHere = (state: GameState, colony: Colony, ore: Ore): number => priceOf(state, ore) * (buyer(state, colony) === 'odo' ? ODO.pays : 1);
/** What Odo asks for so many crates, in whole credits. Each one makes the next dearer, as each one sold makes it cheaper. */
export function askedFor(state: GameState, ore: Ore, crates: number): number {
  let total = 0, price = priceOf(state, ore) * ODO.asks;
  for (let n = 0; n < crates; n += 1) { total += price; price /= SALE_DROP; }
  return Math.ceil(total);
}
/** Only in the open belt does Odo sell ore, and never much of it. */
export const canBuy = (state: GameState, colony: Colony, ore: Ore, crates: number): boolean =>
  state.mode === 'quick' && state.quick.stock >= crates && colony === state.rocks[0] && storeSize(colony) - stored(colony) >= crates && state.credits >= askedFor(state, ore, crates);

export const canBorrow = (state: GameState): boolean => !state.loan.taken && state.credits < LOAN.below;

function sell(state: GameState, colony: Colony, ore: Ore, crates: number, events: GameEvent[]): void {
  const { unpaidEvery } = state.rules, toHauler = buyer(state, colony) === 'hauler';
  for (let n = Math.min(crates, colony.stores[ore]); n > 0; n -= 1) {
    const owed = toHauler && state.loan.owed > 0, unpaid = owed || (unpaidEvery > 0 && (state.shipped + 1) % unpaidEvery === 0);
    const credits = unpaid ? 0 : paidHere(state, colony, ore);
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
  if (command.type !== 'load' && command.type !== 'tank' && command.type !== 'buy') return false;
  const colony = colonyAt(state, command.rock);
  if (colony === undefined) return true;
  if (command.type === 'buy') {
    const { ore, crates } = command;
    if (crates < 1 || !canBuy(state, colony, ore, crates)) return true;
    state.credits -= askedFor(state, ore, crates);
    for (let n = 0; n < crates; n += 1) state.prices[ore].level /= SALE_DROP;
    colony.stores[ore] += crates;
    state.quick.stock -= crates;
    events.push({ type: 'boughtOre', rock: colony.rock, ore, crates });
  } else if (command.type === 'load') {
    if (buyer(state, colony) !== null) sell(state, colony, command.ore, command.crates, events);
  } else if (canLoad(state, colony) && state.credits >= TANK.cost) {
    state.credits -= TANK.cost;
    fillTank(state, colony, command.of);
    events.push({ type: 'bought', rock: colony.rock });
  }
  return true;
}

/** Where prices are drawn to, as a share of the usual. */
function pull({ rules: { rushDays, tideDays }, tick }: GameState): number {
  const day = tick / DAY, rush = rushDays === 0 ? 1 : day < rushDays ? RUSH.high : RUSH.low;
  if (tideDays === 0) return rush;
  // Up, down and back again, in straight lines.
  const part = (day / tideDays) % 1;
  return rush + TIDE * (part < 0.25 ? 4 * part : part < 0.75 ? 2 - 4 * part : 4 * part - 4);
}

function driftPrices(state: GameState): void {
  const rng = createRng(state.rng), usual = pull(state);
  for (const ore of ORES) {
    const price = state.prices[ore];
    price.level += (usual - price.level) * PRICE_RETURN + (rng.next() * 2 - 1) * ORE[ore].drift;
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
    const people = Math.min(state.rules.seats, Math.max(0, roomIn(s) - anvil.people));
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

export const trade: System = {
  start(state) {
    if (state.rules.rushDays > 0) for (const ore of ORES) state.prices[ore] = { level: RUSH.high, history: [1, RUSH.high] };
  },
  apply,
  step,
};
