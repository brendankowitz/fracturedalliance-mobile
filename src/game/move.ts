/** Flying Anvil across the map on its own engines. It takes days, and the colony goes on meanwhile. */
import { distance, type Point } from './board';
import { beltRock, type BeltRock } from './belt';
import { count, number, orNull, shape } from './check';
import { DAY } from './content';
import type { Raider } from './raid';
import { underAttack, type GameState } from './state';
import type { GameEvent } from './systems';
import { hauler, haulerVisit } from './trade';

/** Where a flight goes: so far from a rock, which may itself be moving, or to a place where there is nothing. */
export interface Flight extends Point {
  readonly beside: number | null;
  /** The tick it began. Every day from then on is paid for as it begins. */
  readonly since: number;
}
export const wholeFlight = orNull(shape<Flight>({ x: number, y: number, beside: orNull(count), since: count }));

export type MoveCommand =
  /** Flies Anvil to a place on the map, or beside a rock. `x` and `y` say where from the player pointed at it. */
  | ({ readonly type: 'fly'; readonly beside: number | null } & Point)
  /** Stops it where it is. */
  | { readonly type: 'halt' };
export type MoveEvent =
  | { readonly type: 'underWay' }
  /** It lies still again: where it was going, because it was told to stop, or because the ember has run out. */
  | { readonly type: 'arrived there' | 'halted' | 'ranDry'; readonly beside: number | null }
  /** Raiders came to where Anvil had been, and went home. */
  | { readonly type: 'missedUs'; readonly who: Raider; readonly at: Point }
  /** Old mines that Anvil has flown into. The rock does not notice. */
  | { readonly type: 'crushed'; readonly at: Point };

/** Steps of the map a day with none, one, two and three engines. */
const PACE = [0, 4, 6.5, 8.5] as const;
/** How far beside a rock we lie, how near we may come to any other, and how close to the edge of the map. */
const BESIDE = 18, ROOM = 15, EDGE = 7;
/** A raid flies to where Anvil lay when it set off. If Anvil is further from there than Late Fee flies in a day, it finds nobody. */
export const MISSES = 14;

export const enginesOn = (state: GameState): number => state.rocks[0].buildings.filter((b) => b.kind === 'engine' && b.on).length;
/** Ember that they burn in a day. Whoever starts with a cold engine has one that needs none. */
export const burnsADay = (state: GameState, engines = enginesOn(state)): number => Math.max(0, engines - (state.rules.freeEngine ? 1 : 0));
const paceOf = (state: GameState): number => ((PACE[enginesOn(state)] ?? PACE[3]) * state.rules.engineSpeed) / DAY;

const goalOf = (state: GameState, { x, y, beside }: Omit<Flight, 'since'>): Point => {
  const rock = beside === null ? undefined : beltRock(state, beside);
  return rock === undefined ? { x, y } : { x: rock.x + x, y: rock.y + y };
};
const onMap = ({ x, y }: Point): boolean => x >= EDGE && x <= 100 - EDGE && y >= EDGE && y <= 140 - EDGE;
/** Eight ways round a rock, and eight between them, without asking for an angle. */
const ROUND: readonly Point[] = [[1, 0], [0.92, 0.38], [0.71, 0.71], [0.38, 0.92]].flatMap(([x = 0, y = 0]) => [{ x, y }, { x: -y, y: x }, { x: -x, y: -y }, { x: y, y: -x }]);
/** The place we would come to rest: as near as we may to a rock, on our side of it, or right where the player pointed. */
function restAt(state: GameState, to: Point, beside: number | null): Omit<Flight, 'since'> | null {
  const [anvil] = state.belt.map, rock = beside === null ? undefined : beltRock(state, beside), others = state.belt.map.filter(({ id }) => id !== 0);
  const free = (at: Point): boolean => onMap(at) && others.every((other) => distance(other, at) >= ROOM);
  if (anvil === undefined) return null;
  if (rock === undefined) { const at = { x: Math.max(EDGE, Math.min(100 - EDGE, to.x)), y: Math.max(EDGE, Math.min(140 - EDGE, to.y)) }; return free(at) ? { ...at, beside: null } : null; }
  const [near] = ROUND.map(({ x, y }) => ({ x: x * BESIDE, y: y * BESIDE })).filter((off) => free({ x: rock.x + off.x, y: rock.y + off.y }))
    .sort((a, b) => distance(anvil, { x: rock.x + a.x, y: rock.y + a.y }) - distance(anvil, { x: rock.x + b.x, y: rock.y + b.y }));
  return near === undefined ? null : { ...near, beside: rock.id };
}

export interface FlightPlan {
  readonly at: Point;
  readonly days: number;
  readonly ember: number;
  /** How many of those days our ember lasts. */
  readonly lasts: number;
  /** Where that leaves us: at the end, or short of it. */
  readonly ends: Point;
  /** Whether the next hauler comes while we burn, and cannot land. */
  readonly noHauler: boolean;
  /** Whether a raid that is on its way would find us, or null when there is none. */
  readonly found: boolean | null;
  /** Why it cannot begin, in words for the player. */
  readonly trouble: string | null;
}
const days = (ticks: number): number => Math.max(1, Math.ceil(ticks / DAY));
const say = (n: number): string => `${n} ${n === 1 ? 'day' : 'days'}`;
/** Some of the way from one place to another. */
const along = (a: Point, b: Point, far: number): Point => { const all = distance(a, b), p = all === 0 ? 1 : Math.min(1, far / all); return { x: a.x + (b.x - a.x) * p, y: a.y + (b.y - a.y) * p }; };

/** What a flight would take, and what would come of it. The card shows exactly what the command does. */
export function flightPlan(state: GameState, to: Point, beside: number | null): FlightPlan {
  const [anvil] = state.belt.map, rest = restAt(state, to, beside), here = anvil ?? to, at = rest === null ? to : goalOf(state, rest), pace = paceOf(state), engines = enginesOn(state), far = distance(here, at), a = burnsADay(state);
  const ticks = pace === 0 ? DAY : Math.ceil(far / pace), all = days(ticks), lasts = a === 0 ? all : Math.min(all, Math.floor(state.rocks[0].stores.ember / a)), clock = hauler(state), raid = raidOnUs(state);
  const ends = along(here, at, pace * lasts * DAY), flown = Math.min(ticks, lasts * DAY);
  return {
    at, days: all, ember: all * a, lasts, ends, noHauler: !clock.docked && clock.ticks < flown,
    found: raid === undefined ? null : distance(aimOf(state, raid.id) ?? here, along(here, at, pace * Math.min(lasts * DAY, raid.due - state.tick))) <= MISSES,
    trouble: engines === 0 ? 'Needs a working engine' : state.burn.flight !== null ? 'We are under way' : underAttack(state.rocks[0]) ? 'Not with raiders overhead'
      : clock.docked ? `The hauler is tied up here for ${say(days(state.rules.haulerStays * DAY - clock.ticks))} more`
      : rest === null ? 'No room for us there' : far < 2 ? 'We are there already' : lasts === 0 ? `Needs ${a} ember for the first day` : null,
  };
}

const raidOnUs = (state: GameState): GameState['belt']['journeys'][number] | undefined => state.belt.journeys.filter(({ kind, side, to }) => kind === 'raid' && side !== 'us' && to === 0).sort((a, b) => a.due - b.due)[0];
/** The place a raid on Anvil is flying to. */
export const aimOf = (state: GameState, journey: number): Point | undefined => state.burn.aims.find(({ id }) => id === journey);
/** Whether a raid on its way would find nobody, if we stayed where we are now. */
export function missesUs(state: GameState, journey: number): boolean {
  const aim = aimOf(state, journey), [anvil] = state.belt.map;
  return aim !== undefined && anvil !== undefined && distance(aim, anvil) > MISSES;
}
/** Ticks until a raid that we could still fly away from, or null. */
export function canDodge(state: GameState): number | null {
  const raid = raidOnUs(state), left = raid === undefined ? 0 : raid.due - state.tick, a = burnsADay(state);
  if (raid === undefined || state.burn.flight !== null || missesUs(state, raid.id) || hauler(state).docked) return null;
  return paceOf(state) * left > MISSES && state.rocks[0].stores.ember >= a * Math.ceil(MISSES / (paceOf(state) * DAY)) ? left : null;
}
/** Ticks until we lie still again, as things are. */
export function flightLeft(state: GameState): number {
  const { flight } = state.burn, [anvil] = state.belt.map, pace = paceOf(state);
  return flight === null || anvil === undefined ? 0 : pace === 0 ? DAY : Math.ceil(distance(anvil, goalOf(state, flight)) / pace);
}
/** Where we are going. */
export const flightGoal = (state: GameState): Point | null => (state.burn.flight === null ? null : goalOf(state, state.burn.flight));

export function applyMove(state: GameState, command: MoveCommand, events: GameEvent[]): void {
  const { flight } = state.burn;
  if (command.type === 'halt') {
    if (flight === null) return;
    state.burn.flight = null;
    events.push({ type: 'halted', beside: null });
    return;
  }
  const plan = flightPlan(state, command, command.beside), rest = restAt(state, command, command.beside);
  if (plan.trouble !== null || rest === null) return;
  state.rocks[0].stores.ember -= burnsADay(state);
  state.burn.flight = { ...rest, since: state.tick };
  events.push({ type: 'underWay' });
}

export function stepMove(state: GameState, events: GameEvent[]): void {
  const { burn, tick, belt } = state, [anvil] = belt.map, { stores } = state.rocks[0];
  if (anvil === undefined) return;
  watchRaids(state, anvil, events);
  const { flight } = burn;
  if (flight === null) return;
  // A hauler that finds us under way does not come back before its next time.
  const visit = haulerVisit(state);
  if (visit !== null) burn.skipped = visit;
  const stop = (type: 'arrived there' | 'ranDry'): void => { burn.flight = null; events.push({ type, beside: flight.beside }); };
  if (tick > flight.since && (tick - flight.since) % DAY === 0) {
    const need = burnsADay(state);
    if (stores.ember < need) { stop('ranDry'); return; }
    stores.ember -= need;
  }
  const goal = goalOf(state, flight), next = along(anvil, goal, paceOf(state));
  anvil.x = next.x;
  anvil.y = next.y;
  for (const at of belt.mines.filter((mine) => distance(mine, next) < 5)) { belt.mines = belt.mines.filter((mine) => mine !== at); events.push({ type: 'crushed', at }); }
  if (distance(next, goal) < 0.01) stop('arrived there');
}

/** Lays Anvil beside a rock that it has just run into. */
export function lieBeside(state: GameState, rock: number): void {
  const [anvil] = state.belt.map, rest = restAt(state, { x: 0, y: 0 }, rock);
  if (anvil !== undefined && rest !== null) Object.assign(anvil, goalOf(state, rest));
}

/** Remembers where each raid on Anvil is flying to, and turns those round that would find nothing there. */
function watchRaids(state: GameState, anvil: BeltRock, events: GameEvent[]): void {
  const { belt, burn, tick } = state;
  if (belt.journeys.length === 0 && burn.aims.length === 0) return;
  const raids = belt.journeys.filter(({ kind, side, to }) => kind === 'raid' && side !== 'us' && to === 0);
  burn.aims = raids.map(({ id }) => aimOf(state, id) ?? { x: anvil.x, y: anvil.y }).map(({ x, y }, n) => ({ id: raids[n]?.id ?? 0, x, y }));
  for (const raid of raids) {
    if (raid.due > tick + 1 || raid.side === 'us' || !missesUs(state, raid.id)) continue;
    const { x, y } = aimOf(state, raid.id) ?? anvil;
    belt.journeys = belt.journeys.filter((other) => other !== raid);
    events.push({ type: 'missedUs', who: raid.side, at: { x, y } });
  }
}
