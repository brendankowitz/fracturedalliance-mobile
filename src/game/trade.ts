/** The hauler, what it pays, what it brings, and the one loan. It only ever lands on Anvil. */
import { bank, fillTank, roomIn, stored, storeSize, supply } from './colony';
import { DAY, HAULER, LOAN, ODO, ORE, ORES, PRICE_RETURN, RESERVE_DAYS, RUSH, SALE_DROP, TANK, TIDE, type Ore } from './content';
import { flightLeft } from './move';
import { createRng } from './rng';
import { colonyAt, type Colony, type GameState } from './state';
import type { Command, GameEvent, System } from './systems';
import { isTide } from './tide';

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
  /** The time of a hauler that tied up here is over. A battle may cut its visit in two, and it casts off twice then, but this comes once. */
  | { readonly type: 'visitOver' }
  | { readonly type: 'movedIn' | 'left'; readonly rock: number; readonly people: number };

export interface HaulerClock {
  readonly docked: boolean;
  /** Ticks since it docked, or until it does. */
  readonly ticks: number;
  /** Ticks since the last one left. Only means something once one has. */
  readonly sinceLeft: number;
  /** The last one turned round at the dock, because of a battle, and never tied up. */
  readonly turned?: boolean;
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
/** Whether the hauler has tied up in the visit that is, or just was, due. A battle may have sent it out since. */
export const tiedUp = (state: GameState): boolean => state.fleet.tied !== null && state.fleet.tied >= state.tick - sinceDue(state);
/** For a save from before the state kept `tied`: a hauler that waits out a battle was at the dock until just before it left, if its visit had begun by then. */
export function lastTied(state: GameState): number | null {
  const start = state.tick - sinceDue(state), { away } = state.fleet;
  if (hauler(state).docked) return state.tick;
  return away !== null && start >= 0 && away.from > start && away.from <= start + state.rules.haulerStays * DAY ? Math.min(away.from - 1, state.tick) : null;
}
/** Whether the hauler has cast off in the middle of this visit. Before the state kept `tied`, that was when deals were settled. */
export const castOff = (state: GameState): boolean => { const { away } = state.fleet; return midVisit(state) && away !== null && away.from <= state.tick && away.from > state.tick - sinceDue(state); };
/** Whether everybody on this hauler has got off already. It is here, or waits out a battle in the middle of its visit. */
export const midVisit = (state: GameState): boolean => tiedUp(state) && haulerVisit(state) !== null;
/** When it comes and goes, for all that a battle does to it. */
function besideBattles(state: GameState): HaulerClock {
  const every = state.rules.haulerEvery * DAY, stays = state.rules.haulerStays * DAY, t = state.tick - (HAULER.first - 1) * DAY;
  if (t < 0) return { docked: false, ticks: -t, sinceLeft: Infinity };
  const k = sinceDue(state), start = state.tick - k, { away } = state.fleet, usual = k < stays ? { docked: true, ticks: k, sinceLeft: Infinity } : { docked: false, ticks: every - k, sinceLeft: k - stays };
  if (away === null || away.from >= start + stays) return usual;
  // It keeps out of a battle. If one starts while it is on its way in, it goes straight out again.
  const from = Math.max(away.from, start), back = away.back ?? Infinity, { tied } = state.fleet, turned = tied !== from - 1;
  // It casts off with the next tick, or is on its way back in and has to turn round at the dock.
  if (state.tick < from) return tied === state.tick && from === state.tick + 1 ? usual : { docked: false, ticks: from - state.tick, sinceLeft: Infinity };
  if (state.tick >= back) {
    if (back <= start) return usual;
    // Too late to come back at all: it left when the battle began, and not a second time.
    if (k >= stays) return back >= start + stays ? { ...usual, sinceLeft: state.tick - from, turned } : usual;
    return { ...usual, ticks: state.tick - back };
  }
  return { docked: false, ticks: back < start + stays ? back - state.tick : every - k, sinceLeft: state.tick - from, turned };
}
export function hauler(state: GameState): HaulerClock {
  const every = state.rules.haulerEvery * DAY, t = state.tick - (HAULER.first - 1) * DAY, clock = besideBattles(state), { flight, skipped } = state.burn, passed = skipped !== null && skipped === Math.floor(t / every);
  if (flight === null && !passed) return clock;
  // It cannot land on a rock that is under way, and tries again at its next time.
  const due = every - (t < 0 ? t : t % every);
  let next = clock.docked || passed ? due : clock.ticks;
  for (const left = flightLeft(state); next <= left;) next = next < due ? due : next + every;
  return { ...clock, docked: false, ticks: next, sinceLeft: clock.docked || passed ? Infinity : clock.sinceLeft };
}
/** Ticks until the next hauler docks. `not` is a visit that does not count, even if it is broken off by a battle and goes on after it. */
export function untilHauler(state: GameState, not: number | null): number {
  if (not === null || haulerVisit(state) !== not) return hauler(state).ticks;
  const every = state.rules.haulerEvery * DAY;
  let next = every - sinceDue(state);
  while (next <= flightLeft(state)) next += every;
  return next;
}
/** Ticks until the hauler that is here casts off. A battle that it has kept out of takes from its visit. */
export const staysFor = (state: GameState): number => state.rules.haulerStays * DAY - sinceDue(state);
/** Whether crates can be loaded from this rock now. */
export const canLoad = (state: GameState, colony: Colony): boolean => colony === state.rocks[0] && hauler(state).docked;
/** Whether Odo buys at any time. A captain can have him for a friend, until his command is broken. */
export const odoBuys = ({ rules, relations }: GameState): boolean => rules.sellToOdo && !relations.broken.includes('hollum');
/** Who takes crates here now. The hauler goes first, because it pays more. The ships of the four peoples take only what they ordered: see patches.ts. */
export const buyer = (state: GameState, colony: Colony): 'hauler' | 'odo' | null =>
  (canLoad(state, colony) && state.quick.scenario !== 'patches' ? 'hauler' : odoBuys(state) && colony === state.rocks[0] ? 'odo' : null);

export const priceOf = (state: GameState, ore: Ore): number => ORE[ore].price * state.prices[ore].level;
/** What a crate brings here now. Odo pays less than the hauler. */
export const paidHere = (state: GameState, colony: Colony, ore: Ore): number => priceOf(state, ore) * (buyer(state, colony) === 'odo' ? ODO.pays : state.rules.haulerPays);
/** What Odo asks for so many crates, in whole credits. In the great tide he sells ember at cost. Each one makes the next dearer, as each one sold makes it cheaper. */
export function askedFor(state: GameState, ore: Ore, crates: number): number {
  let total = 0, price = priceOf(state, ore) * (ore === 'ember' && isTide(state) ? 1 : ODO.asks);
  for (let n = 0; n < crates; n += 1) { total += price; price /= SALE_DROP; }
  return Math.ceil(total);
}
/** Only in the open belt does Odo sell ore, and never much of it. */
export const canBuy = (state: GameState, colony: Colony, ore: Ore, crates: number): boolean =>
  state.mode === 'quick' && state.quick.stock >= crates && colony === state.rocks[0] && storeSize(colony) - stored(colony) >= crates && state.credits >= askedFor(state, ore, crates);

export const canBorrow = (state: GameState): boolean => state.quick.scenario === null && !state.loan.taken && state.credits < LOAN.below;

/** Counts one crate as shipped. False when somebody else has a claim on it, and it pays nothing: Marlow, for the loan, on whatever goes to head office, or a debtor's own creditors, on every so many crates. */
export function shipOne(state: GameState, ore: Ore, toHauler: boolean): boolean {
  const { unpaidEvery } = state.rules, owed = toHauler && state.loan.owed > 0;
  if (owed) state.loan.owed -= 1;
  state.shipped += 1;
  state.shippedOf[ore] += 1;
  return !owed && !(unpaidEvery > 0 && state.shipped % unpaidEvery === 0);
}

export function sell(state: GameState, colony: Colony, ore: Ore, crates: number, toHauler: boolean, events: GameEvent[]): void {
  for (let n = Math.min(crates, colony.stores[ore]); n > 0; n -= 1) {
    const price = priceOf(state, ore) * (toHauler ? state.rules.haulerPays : ODO.pays), paid = shipOne(state, ore, toHauler), credits = bank(state, paid ? price : 0, events);
    if (paid) state.prices[ore].level *= SALE_DROP;
    colony.stores[ore] -= 1;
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
    const people = tiedUp(state) ? 0 : arrivals(state, s);
    if (people > 0) { anvil.people += people; events.push({ type: 'movedIn', rock, people }); }
  }
  if (clock.docked) state.fleet.tied = state.tick;
  else if (clock.sinceLeft === 0 && clock.turned !== true) events.push({ type: 'undocked' });
  // Whoever has had enough goes with it, but not before we know that it does not come back.
  if (sinceDue(state) === state.rules.haulerStays * DAY && tiedUp(state)) {
    events.push({ type: 'visitOver' });
    const people = leaving(state);
    if (people > 0) {
      anvil.people -= people;
      anvil.short = 0;
      events.push({ type: 'left', rock, people });
    }
  }
}

/** How many have had enough of thin air or little water, and go with the hauler if it casts off after so many ticks, as things are. `more` get off it before that, `at` a tick, and breathe from the next one on. */
export function leaving(state: GameState, wait = 0, more = { at: Infinity, people: 0 }): number {
  const [anvil] = state.rocks, { people, tanks } = anvil, end = state.tick + wait;
  const lacks = (tick: number): number => { const { air, water } = supply({ ...state, tick }, anvil); return Math.max(0, people + (tick > more.at ? more.people : 0) - Math.min(air, water)); };
  let { short } = anvil, now = state.tick;
  // A tank that runs out before then, or somebody new, changes who has had enough. Until it does, everybody gets their breath back.
  for (const then of [tanks.air - 1, tanks.water - 1, more.at, end].filter((tick) => tick > now && tick <= end).sort((a, b) => a - b)) {
    short = lacks(then) > 0 ? short + then - now : Math.max(0, short - 3 * (then - now));
    now = then;
  }
  return short >= RESERVE_DAYS * DAY ? lacks(end) : 0;
}

export const trade: System = {
  start(state) {
    if (state.rules.rushDays > 0) for (const ore of ORES) state.prices[ore] = { level: RUSH.high, history: [1, RUSH.high] };
  },
  apply,
  step,
};
