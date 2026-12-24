/** The hauler, what it pays, what it brings, and the one loan. It only ever lands on Anvil. */
import { fillTank, roomIn, stored, storeSize, supply } from './colony';
import { DAY, HAULER, LOAN, ODO, ORE, ORES, PRICE_RETURN, RESERVE_DAYS, RUSH, SALE_DROP, TAB, TANK, TIDE, type Ore } from './content';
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
  | { readonly type: 'docked' | 'undocked' | 'loan' | 'tabPaid' }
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
  const every = state.rules.haulerEvery * DAY, begun = (at: number): number => Math.floor((at - (HAULER.first - 1) * DAY) / every), clock = hauler(state);
  // One that keeps out of a battle would have come back to finish its visit.
  const returns = !clock.docked && begun(state.tick) >= 0 && clock.ticks < every - sinceDue(state) && clock.ticks <= tick - state.tick;
  return Math.max(-1, begun(tick)) - Math.max(-1, begun(state.tick)) + Number(returns);
}
/** Ticks since it was last due at the dock. */
const sinceDue = (state: GameState): number => (state.tick - (HAULER.first - 1) * DAY) % (state.rules.haulerEvery * DAY);
/** When it comes and goes, for all that a battle does to it. */
function besideBattles(state: GameState): HaulerClock {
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
export function hauler(state: GameState): HaulerClock {
  const every = state.rules.haulerEvery * DAY, t = state.tick - (HAULER.first - 1) * DAY, clock = besideBattles(state), { flight, skipped } = state.burn, passed = skipped !== null && skipped === Math.floor(t / every);
  if (flight === null && !passed) return clock;
  // It cannot land on a rock that is under way, and tries again at its next time.
  const due = every - (t < 0 ? t : t % every);
  let next = clock.docked || passed ? due : clock.ticks;
  for (const left = flightLeft(state); next <= left;) next = next < due ? due : next + every;
  return { docked: false, ticks: next, sinceLeft: clock.docked || passed ? Infinity : clock.sinceLeft };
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

/** Banks what a crate was sold for, less what goes to pay the tab. Returns what is left. */
export function bank(state: GameState, price: number, events: GameEvent[]): number {
  const taken = Math.min(state.tab, price * TAB.share);
  state.tab -= taken;
  state.credits += price - taken;
  if (taken > 0 && state.tab === 0) events.push({ type: 'tabPaid' });
  return price - taken;
}

/** Counts one crate as shipped. False when somebody else has a claim on it, and it pays nothing: Marlow, for the loan, on whatever goes to head office, or a debtor's own creditors, on every so many crates. */
export function shipOne(state: GameState, ore: Ore, toHauler: boolean): boolean {
  const { unpaidEvery } = state.rules, owed = toHauler && state.loan.owed > 0;
  if (owed) state.loan.owed -= 1;
  state.shipped += 1;
  state.shippedOf[ore] += 1;
  return !owed && !(unpaidEvery > 0 && state.shipped % unpaidEvery === 0);
}

function sell(state: GameState, colony: Colony, ore: Ore, crates: number, toHauler: boolean, events: GameEvent[]): void {
  for (let n = Math.min(crates, colony.stores[ore]); n > 0; n -= 1) {
    const price = priceOf(state, ore) * (toHauler ? 1 : ODO.pays), paid = shipOne(state, ore, toHauler), credits = bank(state, paid ? price : 0, events);
    if (paid) state.prices[ore].level *= SALE_DROP;
    colony.stores[ore] -= 1;
    events.push({ type: 'sold', rock: colony.rock, ore, credits });
  }
}

/** What the hauler would give for everything in Anvil's store at today's prices, before the tab is paid, found by selling it all in a copy. */
export function worthOfStore(state: GameState): number {
  const [{ stores }] = state.rocks, anvil = { ...state.rocks[0], stores: { ...stores } }, prices = { ...state.prices };
  for (const ore of ORES) prices[ore] = { ...prices[ore] };
  const copy = { ...state, prices, loan: { ...state.loan }, shippedOf: { ...state.shippedOf }, tab: 0 };
  for (const ore of ORES) sell(copy, anvil, ore, stores[ore], true, []);
  return copy.credits - state.credits;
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
    const to = buyer(state, colony);
    if (to !== null) sell(state, colony, command.ore, command.crates, to === 'hauler', events);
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

/** Who gets off when the hauler lands: as many as it seats and there is room for. */
export const arrivals = (state: GameState, s = supply(state, state.rocks[0])): number => Math.min(state.rules.seats, Math.max(0, roomIn(s) - state.rocks[0].people));

function step(state: GameState, events: GameEvent[]): void {
  if (state.tick % DAY === 0) driftPrices(state);
  const clock = hauler(state), [anvil] = state.rocks, s = supply(state, anvil), { rock } = anvil;
  if (clock.docked && clock.ticks === 0) {
    events.push({ type: 'docked' });
    // Everybody got off the first time, if it is only back from waiting out a battle.
    const { away } = state.fleet, again = away !== null && away.back === state.tick && away.from > state.tick - sinceDue(state);
    const people = again ? 0 : arrivals(state, s);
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
