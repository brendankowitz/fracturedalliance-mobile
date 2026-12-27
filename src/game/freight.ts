/**
 * Freighters. Each goes to and fro between two rocks of ours, by itself, until it is told to stop. Raiders like them:
 * now and then some lie in wait on the way. They are seen well before they get there, and take nothing from a freighter
 * that stays at home, or that left within a day of the warning.
 */
import { beltRock, mineRisk, payToll, ticksTo, tollFor, type Trip } from './belt';
import { storeSize, stored, supply } from './colony';
import { count, flag, one, orNull, shape, type Check, type Checks } from './check';
import { DAY, ORE, ORES, TANK, type Ore } from './content';
import { sendOff, type Journey } from './journeys';
import { wayBetween } from './pieces';
import { warning } from './raid';
import { createRng } from './rng';
import { isQuiet } from './seeker';
import { colonyAt, contractOf, each, type Colony, type GameState } from './state';
import type { GameEvent } from './systems';

export const CARGOES = ['ore', 'water', 'air'] as const;
export type Cargo = (typeof CARGOES)[number];
export interface Route {
  readonly id: number;
  readonly from: number;
  readonly to: number;
  readonly cargo: Cargo;
  held: boolean;
  /** The tick it was last home. */
  since: number;
  /** The tick raiders next think of it. */
  hunted: number;
  /** Head office's own. It cost nothing, so giving it back brings nothing. */
  readonly lent: boolean;
  /** Sold, or without one of its rocks. It is gone as soon as whatever it carries has been delivered. */
  sold: boolean;
  /** What it still has aboard, and the rock it is docked at, until the store there has room. Null when it is anywhere else. */
  aboard: { readonly rock: number; readonly crates: Readonly<Record<Ore, number>> } | null;
}
/** Raiders on the way of one freighter. */
export interface Ambush {
  readonly route: number;
  /** The ticks they were first seen, get there, and give up. */
  readonly seen: number;
  readonly due: number;
  readonly until: number;
}
export const ambush = shape<Ambush>({ route: count, seen: count, due: count, until: count });

/** What it carries: crates of ore, or days of water or air. Nothing on the way back. */
export interface FreighterLoad { readonly route: number; readonly crates: Readonly<Record<Ore, number>>; readonly tank: 'air' | 'water' | null; /** Whether a mine has gone off under it on this trip. */ readonly struck: boolean }
const crates = shape<Record<Ore, number>>(Object.fromEntries(ORES.map((ore) => [ore, count])) as Checks<Record<Ore, number>>);
export const freighterLoad: Check = shape<FreighterLoad>({ route: count, crates, tank: orNull(one('air', 'water')), struck: flag });
export const route = shape<Route>({ id: count, from: count, to: count, cargo: one(...CARGOES), held: flag, since: count, hunted: count, lent: flag, sold: flag, aboard: orNull(shape({ rock: count, crates })) });
const NOTHING = { crates: each(() => 0), tank: null, struck: false } as const;

export const FREIGHTER = { speed: 11, cost: 300, crates: 12 } as const;
/** Water or air is only sent from a rock that has this much to spare. */
const SPARE = 6;
/** With less than a full hold it waits this long for more. */
const WAIT = 2 * DAY;
/** How long raiders lie in wait, and how long until some come back. */
const LURK = 4 * DAY, REST = 24 * DAY;

/** Only what its buildings make counts, or two rocks could keep each other alive on one tank for ever. */
export const makes = (state: GameState, colony: Colony, of: 'air' | 'water'): boolean => supply(state, { ...colony, tanks: { air: 0, water: 0 } })[of] - colony.people >= SPARE;
export function freightTrip(state: GameState, from: number, to: number, cargo: Cargo): Trip {
  const a = colonyAt(state, from), b = colonyAt(state, to), toll = tollFor(state, from, to), credits = FREIGHTER.cost;
  const trouble = a?.owner !== 'us' || b?.owner !== 'us' || a === b ? 'Not our rock'
    : wayBetween(state, from, to) !== null ? 'Carts go across by themselves'
    : state.belt.routes.some((other) => !other.sold && other.from === from && other.to === to && other.cargo === cargo) ? 'One does that already'
    : (credits > state.credits ? `Short ${Math.ceil(credits - state.credits)} cr` : null);
  return {
    days: Math.max(1, Math.ceil(ticksTo(state, from, to, FREIGHTER.speed) / DAY)), credits, people: 0, trouble,
    risk: mineRisk(state, from, to, 'half the load is lost') ?? (toll > 0 ? `Pays a toll of ${toll} cr each way` : null),
  };
}

/** A freighter that has yet to leave for the first time. */
export const newRoute = (state: GameState, from: number, to: number, cargo: Cargo, lent: boolean): Route =>
  ({ id: state.nextId, from, to, cargo, held: false, since: state.tick, hunted: state.tick + 14 * DAY, lent, sold: false, aboard: null });
/** What selling it brings. */
export const resale = ({ lent }: Route): number => (lent ? 0 : FREIGHTER.cost / 2);

export const flightOf = (state: GameState, { id }: Route): Extract<Journey, { kind: 'freighter' }> | undefined =>
  state.belt.journeys.find((trip): trip is Extract<Journey, { kind: 'freighter' }> => trip.kind === 'freighter' && trip.load.route === id);

/** What the contract asks for goes first, and then whatever sells for most. */
function load(state: GameState, from: Colony): Record<Ore, number> {
  const { goal } = contractOf(state), worth = (ore: Ore): number => (goal.kind === 'shipOre' && goal.ore === ore ? Infinity : ORE[ore].price), hold = each(() => 0);
  let left: number = FREIGHTER.crates;
  for (const ore of [...ORES].sort((a, b) => worth(b) - worth(a))) {
    hold[ore] = Math.min(left, from.stores[ore]);
    left -= hold[ore];
  }
  return hold;
}
const total = (hold: Readonly<Record<Ore, number>>): number => ORES.reduce((sum, ore) => sum + hold[ore], 0);

/** What is left of a load after a mine, and how many crates that cost: half of them all, taken evenly. A tank only leaks: see `dock`. */
export function halve(load: FreighterLoad): [FreighterLoad, number] {
  const crates = { ...load.crates }, lost = Math.floor(total(crates) / 2);
  let left = lost;
  for (const ore of ORES) { const gone = Math.min(left, Math.floor(crates[ore] / 2)); crates[ore] -= gone; left -= gone; }
  // The odd crates of each ore, until it is half.
  for (const ore of ORES) { const gone = Math.min(left, crates[ore], 1); crates[ore] -= gone; left -= gone; }
  return [{ ...load, crates, struck: true }, lost];
}

/** Why a freighter at home is not leaving, in words for the player. Null when it is about to. */
export function waitsFor(state: GameState, { from, to, cargo, held, aboard }: Route): string | null {
  const a = colonyAt(state, from), b = colonyAt(state, to);
  if (a === undefined || b === undefined) return null;
  const name = beltRock(state, from)?.name ?? '', there = beltRock(state, to)?.name ?? '';
  if (aboard !== null) return `Waiting to unload: the store at ${beltRock(state, aboard.rock)?.name ?? ''} is full`;
  if (held) return `Held at ${name}`;
  if (cargo !== 'ore') return !makes(state, a, cargo) ? `No ${cargo} to spare at ${name}` : b.tanks[cargo] - state.tick > ticksTo(state, from, to, FREIGHTER.speed) + 2 * DAY ? `Enough ${cargo} at ${there} for now` : null;
  return stored(a) === 0 ? `Nothing to load at ${name}` : `Loading at ${name}`;
}

function setOut(state: GameState, mine: Route, events: GameEvent[]): void {
  const { id, from, to, cargo, held, since } = mine, a = colonyAt(state, from), b = colonyAt(state, to);
  if (a === undefined || b === undefined || held || mine.sold || mine.aboard !== null) return;
  let hold: Omit<FreighterLoad, 'route'> = { crates: each(() => 0), tank: cargo === 'ore' ? null : cargo, struck: false };
  if (cargo === 'ore') {
    hold = { crates: load(state, a), tank: null, struck: false };
    const many = total(hold.crates);
    if (many === 0 || (many < FREIGHTER.crates && state.tick - since < WAIT)) return;
    for (const ore of ORES) a.stores[ore] -= hold.crates[ore];
  } else if (waitsFor(state, mine) !== null) return;
  payToll(state, 'us', from, to, events);
  sendOff(state, { kind: 'freighter', side: 'us', from, to, due: state.tick + ticksTo(state, from, to, FREIGHTER.speed), load: { route: id, ...hold } }, events);
}

/** Puts as many crates in a store as there is room for, and returns the rest. */
function unload(colony: Colony, hold: Readonly<Record<Ore, number>>): Record<Ore, number> {
  const rest = each(() => 0);
  // A scrapped vault can leave more in store than there is room for.
  let room = Math.max(0, storeSize(colony) - stored(colony));
  for (const ore of ORES) {
    const in_ = Math.min(room, hold[ore]);
    colony.stores[ore] += in_;
    room -= in_;
    rest[ore] = hold[ore] - in_;
  }
  return rest;
}

/** The rock it was at or going to has fallen. What it has aboard goes back to where it came from, or to Anvil. */
function turnBack(state: GameState, at: number, from: number | null, load: FreighterLoad, events: GameEvent[]): void {
  const home = from !== null && from !== at && colonyAt(state, from)?.owner === 'us' ? from : 0;
  sendOff(state, { kind: 'freighter', side: 'us', from: at, to: home, due: state.tick + ticksTo(state, at, home, FREIGHTER.speed), load: { ...load, tank: null, struck: false } }, events);
}
function dock(state: GameState, { from, to, load: hold }: Extract<Journey, { kind: 'freighter' }>, events: GameEvent[]): void {
  const mine = state.belt.routes.find(({ id }) => id === hold.route), there = colonyAt(state, to), empty = total(hold.crates) === 0;
  if (there?.owner !== 'us') {
    if (mine !== undefined && !empty) turnBack(state, to, from, hold, events);
    return;
  }
  if (hold.tank !== null) {
    there.tanks[hold.tank] = Math.max(state.tick, there.tanks[hold.tank]) + (TANK.days * DAY) / (hold.struck ? 2 : 1);
    if (mine !== undefined) events.push({ type: 'delivered', route: mine.id });
  }
  if (mine === undefined) return;
  if (to === mine.from && empty) mine.since = state.tick; else mine.aboard = { rock: to, crates: hold.crates };
}
/** At its berth it waits for room, however long that takes, and never carries anything home again. */
function empty(state: GameState, mine: Route, events: GameEvent[]): void {
  if (mine.aboard === null) return;
  const { rock, crates: before } = mine.aboard, there = colonyAt(state, rock);
  mine.aboard = null;
  if (there?.owner !== 'us') { turnBack(state, rock, mine.from, { route: mine.id, ...NOTHING, crates: before }, events); return; }
  const left = unload(there, before);
  if (total(left) < total(before)) events.push({ type: 'delivered', route: mine.id });
  if (total(left) > 0) mine.aboard = { rock, crates: left };
  else if (!mine.sold) {
    payToll(state, 'us', mine.to, mine.from, events);
    sendOff(state, { kind: 'freighter', side: 'us', from: mine.to, to: mine.from, due: state.tick + ticksTo(state, mine.to, mine.from, FREIGHTER.speed), load: { route: mine.id, ...NOTHING } }, events);
  }
}

/** Hired raiders. Nobody knows who hires them, but they leave Odo's friends alone. */
function hunt(state: GameState, events: GameEvent[]): void {
  const { belt } = state, { tick } = state;
  if (belt.ambush !== null) {
    const { route: id, seen, due, until } = belt.ambush, flight = belt.journeys.find((trip) => trip.kind === 'freighter' && trip.load.route === id), mine = belt.routes.find((other) => other.id === id);
    if (mine === undefined || tick >= until) { belt.ambush = null; return; }
    if (flight?.kind !== 'freighter' || flight.left < seen + DAY || tick < due || (total(flight.load.crates) === 0 && flight.load.tank === null)) return;
    if (tick * 2 < flight.left + flight.due) return;
    belt.journeys = belt.journeys.map((trip) => (trip === flight ? { ...flight, load: { route: id, ...NOTHING } } : trip));
    belt.ambush = null;
    events.push({ type: 'robbed', route: id });
    return;
  }
  const prey = belt.routes.find((mine) => !mine.held && !mine.sold && tick >= mine.hunted);
  if (prey === undefined) return;
  const rng = createRng(state.rng);
  prey.hunted = tick + REST + Math.floor(rng.next() * 8) * DAY;
  state.rng = rng.state;
  if (state.relations.trust.hollum >= 3 || state.relations.broken.includes('hollum') || isQuiet(state)) return;
  const due = tick + warning(state);
  belt.ambush = { route: prey.id, seen: tick, due, until: due + LURK };
  events.push({ type: 'ambush', route: prey.id });
}

export function runFreight(state: GameState, events: GameEvent[]): void {
  for (const event of [...events]) if (event.type === 'arrived' && event.journey.kind === 'freighter') dock(state, event.journey, events);
  for (const mine of state.belt.routes) empty(state, mine, events);
  for (const mine of state.belt.routes) if (flightOf(state, mine) === undefined) setOut(state, mine, events);
  state.belt.routes = state.belt.routes.filter((mine) => { const load = flightOf(state, mine)?.load; return !mine.sold || mine.aboard !== null || (load !== undefined && (load.tank !== null || total(load.crates) > 0)); });
  hunt(state, events);
}
