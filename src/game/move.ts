/** Flying Anvil across the map on its own engines. It takes days, and the colony goes on meanwhile. */
import { distance, type Point } from './board';
import { beltRock, drifted, inside, type BeltRock } from './belt';
import { count, number, orNull, shape } from './check';
import { DAY } from './content';
import { courtRock, leaveCourt, mustStay, tooLate } from './court';
import { goHome } from './contempt';
import type { Journey } from './journeys';
import { isAtHarbour } from './harbour';
import { pieceOf } from './pieces';
import type { Raider } from './raid';
import { isEnemy, underAttack, type Colony, type GameState } from './state';
import type { GameEvent } from './systems';
import { hauler, haulerVisit, staysFor, visitsUntil } from './trade';

/** Where a flight goes: straight to a place on the map. Beside a rock that is moving, it is the place that will be beside it by then. */
export interface Flight extends Point {
  readonly beside: number | null;
  /** The tick it began. Every day from then on is paid for as it begins. */
  readonly since: number;
  /** The steps a tick that its course was worked out for. With another pace it needs another course. */
  readonly pace: number;
  /** The tick since when no engine has run, or null while one does. */
  readonly stalled: number | null;
}
export const wholeFlight = orNull(shape<Flight>({ x: number, y: number, beside: orNull(count), since: count, pace: number, stalled: orNull(count) }));

export type MoveCommand =
  /** Flies Anvil to a place on the map, or beside a rock. `x` and `y` say where from the player pointed at it. */
  | ({ readonly type: 'fly'; readonly beside: number | null } & Point)
  /** Stops it where it is. */
  | { readonly type: 'halt' };
export type MoveEvent =
  | { readonly type: 'underWay' }
  /** No engine runs any more. It waits a day for one, and then gives up. */
  | { readonly type: 'stalled' }
  /** It lies still again: where it was going, because it was told to stop, or because the ember or the last engine gave out. */
  | { readonly type: 'arrived there' | 'halted' | 'ranDry' | 'wentCold'; readonly beside: number | null }
  /** Raiders or missiles came to where Anvil had been, and found nobody. */
  | { readonly type: 'missedUs'; readonly what: Attack; readonly who: Raider; readonly at: Point }
  /** Old mines that Anvil has flown into. The rock does not notice. */
  | { readonly type: 'crushed'; readonly at: Point };

/** What can be on its way to us, for whoever puts it in words. */
export type Attack = 'raid' | 'gunship' | 'missiles';

/** Steps of the map a day with none, one, two and three engines. */
const PACE = [0, 4, 6.5, 8.5] as const;
/** How far beside a rock we lie, and how near we may come to any other. */
const BESIDE = 18, ROOM = 15;
/** So near is there. It is far more than all the rounding of a long flight, and far less than anybody can see. */
const NEAR = 1e-6;
/** Raids and missiles fly to where Anvil lay when they set off. If Anvil is further from there than Late Fee flies in a day, they find nobody. */
export const MISSES = 14;

export const enginesOn = (state: GameState): number => state.rocks[0].buildings.filter((b) => b.kind === 'engine' && b.on).length;
/** Ember that they burn in a day. Whoever starts with a cold engine has one that needs none. */
export const burnsADay = (state: GameState, engines = enginesOn(state)): number => Math.max(0, engines - (state.rules.freeEngine ? 1 : 0));
/** Steps of the map a day with as many engines as a rock can have. */
export const fastest = (state: GameState): number => PACE[3] * state.rules.engineSpeed;
const paceOf = (state: GameState): number => ((PACE[enginesOn(state)] ?? PACE[3]) * state.rules.engineSpeed) / DAY;

/** Eight ways round a rock, and eight between them, without asking for an angle. */
const ROUND: readonly Point[] = [[1, 0], [0.92, 0.38], [0.71, 0.71], [0.38, 0.92]].flatMap(([x = 0, y = 0]) => [{ x, y }, { x: -y, y: x }, { x: -x, y: -y }, { x: y, y: -x }]);
/** Ticks until we are where something will be by then, at so many steps a tick. Nothing out there is faster than our engines. */
function ticksTo(here: Point, place: (ticks: number) => Point, pace: number): number {
  if (pace === 0 || pace === Infinity) return 0;
  const there = (ticks: number): boolean => distance(here, place(ticks)) <= ticks * pace + NEAR;
  let most = 1;
  while (!there(most)) most *= 2;
  for (let least = Math.floor(most / 2); most - least > 1;) { const half = Math.floor((least + most) / 2); if (there(half)) most = half; else least = half; }
  return most;
}
interface Course extends Point { readonly ticks: number }
/** The way to where we would come to rest: as soon as we can beside a rock, or right where the player pointed. `late` is 1 when the belt has already moved in this tick, and we have not. It is below 0 for a flight that begins so many ticks from now, and then we may begin it somewhere else. */
function courseTo(state: GameState, to: Point, beside: number | null, pace: number, late = 0, anvil: Point | undefined = state.belt.map[0]): Course | null {
  const rock = beside === null ? undefined : beltRock(state, beside), others = state.belt.map.filter(({ id }) => id !== 0 && pieceOf(state, id) === undefined);
  if (anvil === undefined) return null;
  const free = ({ ticks, ...at }: Course): boolean => distance(inside(state, at), at) < NEAR && others.every((other) => distance(drifted(state, other, ticks - late), at) >= ROOM);
  const place = inside(state, to), off = rock === undefined ? [] : ROUND.map(({ x, y }) => (ticks: number): Point => { const there = drifted(state, rock, ticks - late); return { x: there.x + x * BESIDE, y: there.y + y * BESIDE }; });
  return (rock === undefined ? [(): Point => place] : off).map((spot) => { const at = spot(ticksTo(anvil, spot, pace)); return { ...at, ticks: ticksTo(anvil, () => at, pace) }; })
    .sort((a, b) => a.ticks - b.ticks || distance(anvil, a) - distance(anvil, b)).find(free) ?? null;
}

/** Ticks until we could be back at the courthouse, when we are at `from` in `after` ticks and turn round at once. */
function backIn(state: GameState, from: Point, after: number): number {
  const tribunal = courtRock(state), pace = paceOf(state);
  if (tribunal === undefined) return after;
  // Another rock may be in the way just then. It will move on, so the straight way there has to do.
  return after + (courseTo(state, tribunal, tribunal.id, pace, -after, from)?.ticks ?? ticksTo(from, (ticks) => drifted(state, tribunal, after + ticks), pace));
}

export interface FlightPlan {
  readonly at: Point;
  readonly days: number;
  readonly ember: number;
  /** How many of those days our ember lasts. */
  readonly lasts: number;
  /** Where that leaves us: at the end, or short of it. */
  readonly ends: Point;
  /** The ticks until then. */
  readonly flown: number;
  /** How many haulers come while we burn, and cannot land. */
  readonly missed: number;
  /** The first attack that would find us. When none would, the first of all, or null when none is on its way. */
  readonly attack: { readonly what: Attack; readonly finds: boolean } | null;
  /** Why it cannot begin, in words for the player. */
  readonly trouble: string | null;
}
/** Why the engines have to wait for what is in the sky over us, in words for the player. */
export const skyOver = (colony: Colony): string | null => (underAttack(colony) ? (colony.ships.some(({ hull }) => hull === 'contempt') ? 'Not with the gunship overhead' : 'Not with raiders overhead') : colony.missiles.some((missile) => isEnemy(colony, missile)) ? 'Not with missiles coming down' : null);
const days = (ticks: number): number => Math.max(1, Math.ceil(ticks / DAY));
const say = (n: number): string => `${n} ${n === 1 ? 'day' : 'days'}`;
/** Some of the way from one place to another. */
const along = (a: Point, b: Point, far: number): Point => { const all = distance(a, b), p = all === 0 ? 1 : Math.min(1, far / all); return { x: a.x + (b.x - a.x) * p, y: a.y + (b.y - a.y) * p }; };

/** Where Anvil will be in so many ticks, when it flies on for `flown` of them at the most, and then lies still. */
function anvilIn(state: GameState, to: Point, pace: number, flown: number, ticks: number): Point {
  const here = state.belt.map[0] ?? to, burning = Math.min(ticks, flown);
  return drifted(state, along(here, to, pace * burning), ticks - burning);
}
/** A raid turns back a tick before it would be here, so this is when it looks for us. */
const looksIn = (state: GameState, raid: { readonly due: number }): number => Math.max(0, raid.due - 1 - state.tick);

/** What a flight would take, and what would come of it. The card shows exactly what the command does. */
export function flightPlan(state: GameState, to: Point, beside: number | null): FlightPlan {
  const pace = paceOf(state), course = courseTo(state, to, beside, pace), here = state.belt.map[0] ?? to, at = course ?? inside(state, to), engines = enginesOn(state), a = burnsADay(state);
  const ticks = course?.ticks ?? 0, all = days(ticks), lasts = a === 0 ? all : Math.min(all, Math.floor(state.rocks[0].stores.ember / a)), flown = Math.min(ticks, lasts * DAY), clock = hauler(state);
  const attacks = raidsOnUs(state).map((raid) => ({ what: whatIs(raid), finds: distance(aimOf(state, raid.id) ?? here, anvilIn(state, at, pace, flown, looksIn(state, raid))) <= MISSES + NEAR }));
  return {
    at: { x: at.x, y: at.y }, days: all, ember: all * a, lasts, flown, ends: anvilIn(state, at, pace, flown, flown), missed: visitsUntil(state, state.tick + flown),
    attack: attacks.find(({ finds }) => finds) ?? attacks[0] ?? null,
    trouble: mustStay(state) ?? (isAtHarbour(state) ? 'We lie at the harbour, and we stay' : null) ?? (beside !== null && pieceOf(state, beside) !== undefined ? 'It lies beside us already' : engines === 0 ? 'Needs a working engine' : state.burn.flight !== null ? 'We are under way' : skyOver(state.rocks[0]) !== null ? skyOver(state.rocks[0])
      : clock.docked ? `The hauler is tied up here for ${say(days(staysFor(state)))} more`
      : course === null ? 'No room for us there' : tooLate(state, beside, backIn(state, at, ticks)) !== null ? tooLate(state, beside, backIn(state, at, ticks))
      : distance(here, at) < 2 ? 'We are there already' : lasts === 0 ? `Needs ${a} ember for the first day` : null),
  };
}

const whatIs = (trip: Journey): Attack => (trip.kind === 'missiles' ? 'missiles' : trip.kind === 'raid' && trip.load.contempt === true ? 'gunship' : 'raid');
/** The place a raid on Anvil is flying to. */
export const aimOf = (state: GameState, journey: number): Point | undefined => state.burn.aims.find(({ id }) => id === journey);
/** Whether a raid on its way will find nobody, as things are. */
export function missesUs(state: GameState, journey: number): boolean {
  const aim = aimOf(state, journey), raid = state.belt.journeys.find(({ id }) => id === journey), [anvil] = state.belt.map;
  return aim !== undefined && raid !== undefined && anvil !== undefined && distance(aim, anvilIn(state, state.burn.flight ?? anvil, paceOf(state), flightLeft(state), looksIn(state, raid))) > MISSES + NEAR;
}
/** The first attack that would find us and that we could still fly away from, and the ticks until it is here. */
export function canDodge(state: GameState): { readonly what: Attack; readonly ticks: number } | null {
  const a = burnsADay(state), pace = paceOf(state), away = Math.floor((MISSES + NEAR) / pace) + 1, [anvil] = state.belt.map;
  // Whichever way we fly, it is no further back than that and the same again.
  if (pace === 0 || anvil === undefined || mustStay(state) !== null || isAtHarbour(state) || tooLate(state, null, backIn(state, anvil, away) + away) !== null || state.burn.flight !== null || hauler(state).docked || state.rocks[0].stores.ember < a * days(away)) return null;
  const raid = raidsOnUs(state).find((other) => away <= looksIn(state, other) && !missesUs(state, other.id));
  return raid === undefined ? null : { what: whatIs(raid), ticks: raid.due - state.tick };
}
/** Ticks until we lie still again, as things are: there, out of ember, or tired of waiting for an engine. */
export function flightLeft(state: GameState): number {
  const { flight } = state.burn, [anvil] = state.belt.map, pace = paceOf(state), a = burnsADay(state);
  if (flight === null || anvil === undefined) return 0;
  const paid = DAY - ((state.tick - flight.since) % DAY), fuel = a === 0 ? Infinity : paid + DAY * Math.floor(state.rocks[0].stores.ember / a);
  return pace === 0 ? (flight.stalled ?? state.tick) + DAY - state.tick : Math.min(fuel, ticksTo(anvil, () => flight, pace));
}
/** Where we are going. */
export const flightGoal = (state: GameState): Point | null => state.burn.flight;

export function applyMove(state: GameState, command: MoveCommand, events: GameEvent[]): void {
  const { flight } = state.burn, pace = paceOf(state);
  if (command.type === 'halt') {
    if (flight === null) return;
    state.burn.flight = null;
    events.push({ type: 'halted', beside: null });
    return;
  }
  const { trouble, at } = flightPlan(state, command, command.beside);
  if (trouble !== null) return;
  state.rocks[0].stores.ember -= burnsADay(state);
  state.burn.flight = { ...at, beside: command.beside, since: state.tick, pace, stalled: null };
  leaveCourt(state, command.beside);
  events.push({ type: 'underWay' });
}

export function stepMove(state: GameState, events: GameEvent[]): void {
  const [anvil] = state.belt.map, { flight } = state.burn;
  if (anvil === undefined) return;
  watchRaids(state, anvil);
  if (flight !== null) flyOn(state, flight, anvil, events);
  turnBack(state, events);
}

function flyOn(state: GameState, was: Flight, anvil: BeltRock, events: GameEvent[]): void {
  const { burn, tick, belt } = state, { stores } = state.rocks[0], pace = paceOf(state);
  // A hauler that finds us under way does not come back before its next time.
  const visit = haulerVisit(state);
  if (visit !== null) burn.skipped = visit;
  const stop = (type: 'arrived there' | 'ranDry' | 'wentCold'): void => { burn.flight = null; events.push({ type, beside: was.beside }); };
  // Power fails for an hour now and then, and that is no reason to give up.
  if (pace === 0) {
    const stalled = was.stalled ?? tick;
    if (was.stalled === null) events.push({ type: 'stalled' });
    if (tick - stalled >= DAY) stop('wentCold'); else burn.flight = { ...was, pace, stalled };
    return;
  }
  // Slower or faster than we thought, we would come to where a moving rock is not.
  const flight = pace === was.pace ? was : { ...was, ...pick(courseTo(state, was, was.beside, pace, 1) ?? was), pace, stalled: null };
  burn.flight = flight;
  const there = distance(anvil, flight) <= pace + NEAR;
  Object.assign(anvil, there ? pick(flight) : along(anvil, flight, pace));
  for (const at of belt.mines.filter((mine) => distance(mine, anvil) < 5)) { belt.mines = belt.mines.filter((mine) => mine !== at); events.push({ type: 'crushed', at }); }
  if (there) { stop('arrived there'); return; }
  if ((tick - flight.since) % DAY !== 0) return;
  const need = burnsADay(state);
  if (stores.ember < need) stop('ranDry'); else stores.ember -= need;
}
const pick = ({ x, y }: Point): Point => ({ x, y });

/** Lays Anvil beside a rock that it has just run into. */
export function lieBeside(state: GameState, rock: number): void {
  const [anvil] = state.belt.map, course = courseTo(state, { x: 0, y: 0 }, rock, Infinity);
  if (anvil !== undefined && course !== null) Object.assign(anvil, pick(course));
}

/** What is on its way to attack Anvil, the first to come first. */
const raidsOnUs = (state: GameState): Journey[] => state.belt.journeys.filter(({ kind, side, to }) => (kind === 'raid' || kind === 'missiles') && side !== 'us' && to === 0).sort((x, y) => x.due - y.due);
/** Remembers where each raid on Anvil is flying to. */
function watchRaids(state: GameState, anvil: BeltRock): void {
  if (state.belt.journeys.length === 0 && state.burn.aims.length === 0) return;
  // Whoever is after the record goes to where we will be, if we keep to our course.
  const { court: { phase }, burn: { flight } } = state, ahead = (raid: Journey): Point => (phase === 'sell' && flight !== null ? anvilIn(state, flight, paceOf(state), flightLeft(state), looksIn(state, raid)) : anvil);
  state.burn.aims = raidsOnUs(state).map((raid) => ({ id: raid.id, ...pick(aimOf(state, raid.id) ?? ahead(raid)) }));
}
/** Turns those round that are about to find nothing. */
function turnBack(state: GameState, events: GameEvent[]): void {
  for (const raid of raidsOnUs(state)) {
    const at = aimOf(state, raid.id);
    if (at === undefined || raid.side === 'us' || raid.due > state.tick + 1 || !missesUs(state, raid.id)) continue;
    state.belt.journeys = state.belt.journeys.filter((other) => other !== raid);
    // Nothing of theirs has come down, so there is no danger money for it.
    state.barrage.salvos = state.barrage.salvos.filter(({ id }) => id !== raid.id);
    if (whatIs(raid) === 'gunship') goHome(state);
    events.push({ type: 'missedUs', what: whatIs(raid), who: raid.side, at: pick(at) });
  }
}
