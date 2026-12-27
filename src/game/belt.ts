/**
 * The belt map: where the rocks are, whose they are, and what we send between them. Late Fee lights up the dark, and
 * settlers make a second home. The other parts are in files of their own: how a belt is dealt in shapes.ts, freighters
 * in freight.ts, and the rival who looks for the same rock in seeker.ts.
 */
import { cos, sin } from './angle';
import { dealSite, distance, type Point, type Site } from './board';
import { count, flag, list, number, one, orNull, shape, text } from './check';
import { roomIn, supply } from './colony';
import { DAY, ORES, RESERVE_DAYS, type Ore, type Seam } from './content';
import { lateFeeOf, lateFeeStays } from './fleet';
import { ambush, freightTrip, halve, newRoute, resale, route, runFreight, type Ambush, type Cargo, type Route } from './freight';
import { journey, moveJourneys, sendOff, type Journey } from './journeys';
import { pieceOf, wayBetween } from './pieces';
import { newRival, rebuild } from './rival';
import { mixSeed } from './rng';
import { seek, seeker, type Seeker } from './seeker';
import { dealMap, dealMines, ORBITS, SHAPES, TALL, type ShapeId } from './shapes';
import { colonyAt, contractOf, newColony, type Colony, type GameState, type Owner, type Rival, type Side } from './state';
import type { GameEvent, System } from './systems';

/** What a contract says of its map. Contracts without one have no belt at all. */
export interface BeltPlan {
  /** How many, with Anvil and the rivals'. A wreck field has some wrecks besides. */
  readonly rocks: number;
  /** How well built each of them is, from 1 to 5. */
  readonly rivals: readonly { readonly who: Rival; readonly strength: number; /** Whether the courthouse stands on it. */ readonly court?: true; /** Whether it is the harbour, where nobody has ever dug. */ readonly dock?: true; /** About how far from Anvil they live, where it matters. */ readonly away?: number }[];
  /** Left to the seed when it is not given. */
  readonly shape?: ShapeId;
  /** An ore that Anvil has none of, so that it has to be found. */
  readonly missing?: Ore;
  /** A rival who looks for the missing ore as well, from one day on, and settles a rock that has it on another. */
  readonly seeker?: { readonly who: Rival; readonly from: number; readonly settles: number };
}

/** Rocks on the map as they are drawn. Each is a picture in design/art. */
const LOOKS = ['map-anvil', 'map-rock-1', 'map-rock-2', 'map-rock-3', 'map-rock-4', 'map-rock-5', 'map-rock-6', 'map-ice', 'map-core', 'map-wreck', 'map-tribunal', 'map-helion', 'map-harbour'] as const;
export type RockLook = (typeof LOOKS)[number];

export interface BeltRock extends Point {
  /** Anvil is 0. A colony on a rock has the same number in `rock`. */
  readonly id: number;
  readonly name: string;
  readonly look: RockLook;
  owner: Owner | null;
  seen: boolean;
  /** Ores it has far more of than other rocks. */
  readonly rich: readonly Ore[];
  readonly ice: boolean;
  /** Whether something strange waits there for a scout. */
  find: boolean;
  /** Credits in scrap for the first scout to come by. */
  salvage: number;
  /** Whether somebody has flown a rock into it, and left it in pieces. */
  broken: boolean;
}

export interface BeltState {
  /** Null in a contract without a map. */
  shape: ShapeId | null;
  /** Across from 0 to 100, and down from 0 to 140. Empty in a contract without a map. */
  map: BeltRock[];
  journeys: Journey[];
  /** Places we have got to, for a contract that asks for one. */
  reached: string[];
  /** Old minefields that nobody has cleared. */
  mines: Point[];
  routes: Route[];
  ambush: Ambush | null;
  seeker: Seeker | null;
  /** The tick head office lends a second rock and a freighter, or null when it will not, or has. */
  lends: number | null;
}

export type BeltCommand =
  | { readonly type: 'scout' | 'settle' | 'move'; readonly rock: number; readonly to: number }
  | { readonly type: 'freight'; readonly rock: number; readonly to: number; readonly cargo: Cargo }
  /** Keeps a freighter at home, lets it go again, or sells it for half its price. */
  | { readonly type: 'hold' | 'sell'; readonly route: number };
export type BeltEvent =
  /** A rock is seen for the first time, or somebody of ours has landed on it for good. */
  | { readonly type: 'lit' | 'settled' | 'lent'; readonly rock: number }
  /** A scout has come upon something strange. */
  | { readonly type: 'odd'; readonly rock: number }
  | { readonly type: 'salvage' | 'toll'; readonly rock: number; readonly credits: number }
  /** An old mine has gone off under a ship of ours. `people` or `crates` is what it cost. */
  | { readonly type: 'mined'; readonly at: Point; readonly people: number; readonly crates: number; /** Whether it was a tank of air or water, which leaked. */ readonly tank: boolean }
  /** A minefield on the way to this rock is gone. */
  | { readonly type: 'swept'; readonly rock: number; readonly mines: readonly Point[] }
  /** Somebody else has settled it, and `late` when our own settlers were on their way there. */
  | { readonly type: 'claimed'; readonly rock: number; readonly who: Rival }
  | { readonly type: 'late'; readonly rock: number }
  /** A rock of ours has lost its command centre, and its people are coming home. */
  | { readonly type: 'given up'; readonly rock: number }
  | { readonly type: 'freighter' | 'delivered' | 'ambush' | 'robbed'; readonly route: number };

/** What each kind of journey of this system carries, and the check for it in a save. */
export type ScoutLoad = Readonly<Record<string, never>>;
export const scoutLoad = shape<ScoutLoad>({});
/** Only people with a kit can live on a wild rock. The others are moving house, or on their way home. */
export interface SettlersLoad { readonly people: number; readonly kit: boolean; /** Whether a mine has gone off under them on this trip. */ readonly struck: boolean }
export const settlersLoad = shape<SettlersLoad>({ people: count, kit: flag, struck: flag });

/** Steps of the map a day, and what each trip takes. The kit is the command centre that settlers live in. */
export const SCOUT = { speed: 14 } as const;
export const SETTLERS = { speed: 8, people: 4, kit: 400, stay: 2 } as const;
/** What the holder of the middle of a long drift asks of whoever goes by. */
export const TOLL = 15;
/** How many times that when he does not trust us at all. He never shuts the way, or the rock behind it could not be reached. */
const GRUDGE = 3;
/** How close to the edge of the map Anvil may lie. */
const EDGE = 7;
/** How close to the middle of a minefield is too close. */
const MINEFIELD = 7;

export const beltRock = (state: GameState, id: number): BeltRock | undefined => state.belt.map.find((rock) => rock.id === id);
/** Whether a rock has been broken in four. Its ground is still there, but nobody on it. */
export const inPieces = (state: GameState, id: number): boolean => beltRock(state, id)?.broken === true;
/** How many days it takes from one rock to another, at so many steps of the map a day. */
export function daysTo(state: GameState, from: number, to: number, speed: number): number {
  const a = beltRock(state, from), b = beltRock(state, to);
  return a === undefined || b === undefined ? Infinity : distance(a, b) / speed;
}
/** The rocks we live on, Anvil first. */
export const homes = (state: GameState): Colony[] => state.rocks.filter((colony) => colony.owner === 'us');
/** Puts a colony on its rock, ours or theirs, and its owner on the map. */
export function addColony(state: GameState, colony: Colony): void {
  state.rocks.push(colony);
  const rock = beltRock(state, colony.rock);
  if (rock !== undefined) { rock.owner = colony.owner; rock.seen ||= colony.owner === 'us'; }
}

/** The ground of a rock on the map, the same every time it is asked for. */
export function siteOf(state: GameState, { id, rich, ice }: BeltRock): Site {
  if (id === 0) return state.rocks[0].site;
  const deposits: Seam[] = ['greyline', 'greyline', 'ember', 'verdite', ...rich.flatMap((ore) => [ore, ore, ore]), ...(ice ? ['ice', 'ice'] as const : [])];
  return dealSite(mixSeed(state.seed, id), { deposits });
}

/** The minefields on a straight way from one rock to another. */
export function minesBetween(state: GameState, from: number, to: number): Point[] {
  const a = beltRock(state, from), b = beltRock(state, to);
  if (a === undefined || b === undefined || wayBetween(state, from, to) !== null) return [];
  const x = b.x - a.x, y = b.y - a.y, long = x * x + y * y;
  return state.belt.mines.filter((mine) => {
    const along = Math.max(0, Math.min(1, ((mine.x - a.x) * x + (mine.y - a.y) * y) / long));
    return distance(mine, { x: a.x + x * along, y: a.y + y * along }) < MINEFIELD;
  });
}

/** What to say of mines on the way. On a slow orbit the way moves while a ship is on it, so nobody can be sure. */
export const mineRisk = (state: GameState, from: number, to: number, cost: string): string | null =>
  state.belt.mines.length === 0 || wayBetween(state, from, to) !== null ? null : state.belt.shape === 'orbit' ? 'There may be mines on the way' : minesBetween(state, from, to).length > 0 ? `Mines on the way: ${cost}` : null;

/** The rock in the middle of a long drift, when it is somebody's and lies between these two. It stays the same one when Anvil moves. */
function gate(state: GameState, from: number, to: number): BeltRock | null {
  const { shape: kind, map } = state.belt, a = beltRock(state, from), b = beltRock(state, to);
  if (kind !== 'drift' || a === undefined || b === undefined || wayBetween(state, from, to) !== null) return null;
  const others = map.filter(({ id }) => id !== 0 && pieceOf(state, id) === undefined).sort((one, other) => one.y - other.y), middle = others[Math.floor((others.length + 1) / 2)];
  return middle === undefined || middle.owner === null || (middle.y - a.y) * (middle.y - b.y) >= 0 ? null : middle;
}

/** What sending something would take, and why it cannot go. The interface shows exactly what the command will do. */
export interface Trip {
  readonly days: number;
  readonly credits: number;
  readonly people: number;
  /** Why it cannot be done, in words for the player. Null when it can. */
  readonly trouble: string | null;
  /** What will probably go wrong on the way. */
  readonly risk: string | null;
}
const inDays = (ticks: number): number => Math.max(1, Math.ceil(ticks / DAY));
/** Every trip takes at least a day. */
export const ticksTo = (state: GameState, from: number, to: number, speed: number, side: Side = 'us'): number =>
  Math.max(DAY, Math.round((daysTo(state, from, to, speed) * DAY) / (side === 'us' ? state.rules.shipSpeed : 1)));

/** The toll that we pay on the way. */
export function tollFor(state: GameState, from: number, to: number): number {
  const middle = gate(state, from, to), who = middle?.owner ?? null;
  if (who === null || who === 'us') return 0;
  return state.relations.trust[who] === 0 ? TOLL * GRUDGE : TOLL;
}
const short = (state: GameState, credits: number): string | null => (credits > 0 && credits > state.credits ? `Short ${Math.ceil(credits - state.credits)} cr` : null);

/** Late Fee, when it is out. */
export const lateFee = (state: GameState): Journey | undefined => state.belt.journeys.find(({ kind, side }) => kind === 'scout' && side === 'us');
export function scoutTrip(state: GameState, from: number, to: number): Trip {
  const rock = beltRock(state, to), toll = tollFor(state, from, to), out = lateFee(state), mined = minesBetween(state, from, to).length > 0;
  // It feels its way through a minefield, and clears it.
  const ticks = ticksTo(state, from, to, SCOUT.speed) * (mined ? 2 : 1);
  const home = out === undefined ? 0 : out.due - state.tick + (colonyAt(state, out.to)?.owner === 'us' ? 0 : ticksTo(state, out.to, out.from ?? 0, SCOUT.speed));
  const known = rock === undefined || (rock.seen && !rock.find && rock.salvage === 0 && !mined);
  return {
    days: inDays(ticks), credits: toll, people: 0, risk: null,
    trouble: known ? 'Late Fee has seen it all' : out !== undefined ? `Late Fee is out for ${inDays(home)} more ${inDays(home) === 1 ? 'day' : 'days'}` : lateFeeStays(state, from) ?? short(state, toll),
  };
}

export const isWreck = (rock: BeltRock): boolean => rock.look === 'map-wreck';
const isShip = (rock: BeltRock): boolean => rock.look === 'map-helion';
/** People already on their way to a rock. */
const coming = (state: GameState, to: number): number =>
  state.belt.journeys.reduce((sum, trip) => sum + (trip.kind === 'settlers' && trip.side === 'us' && trip.to === to ? trip.load.people : 0), 0);
export function settleTrip(state: GameState, from: number, to: number): Trip {
  const rock = beltRock(state, to), home = colonyAt(state, from), toll = tollFor(state, from, to), credits = SETTLERS.kit + toll, { people, stay } = SETTLERS;
  const trouble = rock === undefined || home?.owner !== 'us' ? 'Nobody to send'
    : !rock.seen ? 'Send Late Fee to look first'
    : isWreck(rock) ? 'Nobody can live on a wreck'
    : isShip(rock) ? 'They have not asked us in'
    : rock.owner !== null ? 'Somebody lives there'
    : coming(state, to) > 0 ? 'Settlers are on their way'
    : home.people < people + stay ? `Needs ${people + stay - home.people} more people here first` : short(state, credits);
  return { days: inDays(ticksTo(state, from, to, SETTLERS.speed)), credits, people, trouble, risk: mineRisk(state, from, to, 'we will lose 1') };
}
/** What can be in the way of moving people, besides money. */
export const NO_ROOM = 'No room for more people there', NONE_SPARE = 'Too few people here to spare any';
/** Moving people between two rocks of ours: as many as there is room for, up to a shipload. */
export function moveTrip(state: GameState, from: number, to: number): Trip {
  const home = colonyAt(state, from), there = colonyAt(state, to), toll = tollFor(state, from, to);
  const spare = Math.max(0, (home?.people ?? 0) - SETTLERS.stay), room = there === undefined ? 0 : Math.max(0, roomIn(supply(state, there)) - there.people - coming(state, to));
  return {
    days: inDays(ticksTo(state, from, to, SETTLERS.speed)), credits: toll, people: Math.min(SETTLERS.people, spare, room), risk: mineRisk(state, from, to, 'we will lose 1'),
    trouble: there?.owner !== 'us' || home?.owner !== 'us' ? 'Not our rock' : room === 0 ? NO_ROOM : spare === 0 ? NONE_SPARE : short(state, toll),
  };
}

/** Rent for whoever passes a gate of ours, and money gone when it is someone else's. */
export function payToll(state: GameState, side: Journey['side'], from: number, to: number, events: GameEvent[]): void {
  const middle = gate(state, from, to);
  if (middle === null || (side === 'us') === (middle.owner === 'us')) return;
  const credits = side === 'us' ? -Math.min(tollFor(state, from, to), state.credits) : TOLL;
  state.credits += credits;
  events.push({ type: 'toll', rock: middle.id, credits });
}

/** Lets the light in. */
function light(rock: BeltRock, events: GameEvent[]): void {
  if (rock.seen) return;
  rock.seen = true;
  events.push({ type: 'lit', rock: rock.id });
}
/** The dark rocks nearest to Anvil. */
const dark = (state: GameState): BeltRock[] => {
  const [anvil] = state.belt.map;
  return anvil === undefined ? [] : state.belt.map.filter((rock) => !rock.seen).sort((a, b) => distance(a, anvil) - distance(b, anvil));
};
export const allSeen = (state: GameState): boolean => dark(state).length === 0;

function send(state: GameState, kind: 'scout' | 'settlers', { rock: from, to }: { readonly rock: number; readonly to: number }, trip: Trip, events: GameEvent[], kit = false): void {
  payToll(state, 'us', from, to, events);
  if (kind === 'scout') {
    // While it scouts it cannot fight.
    const own = lateFeeOf(state);
    if (own !== undefined) own.at = null;
    const slow = minesBetween(state, from, to).length > 0 ? 2 : 1;
    sendOff(state, { kind, side: 'us', from, to, due: state.tick + ticksTo(state, from, to, SCOUT.speed) * slow, load: {} }, events);
  } else sendOff(state, { kind, side: 'us', from, to, due: state.tick + ticksTo(state, from, to, SETTLERS.speed), load: { people: trip.people, kit, struck: false } }, events);
}

/** What a scout of ours turns up, and then it comes home. */
function look(state: GameState, { from, to }: Journey, events: GameEvent[]): void {
  const rock = beltRock(state, to), back = from ?? 0;
  if (rock === undefined) return;
  const mined = minesBetween(state, back, to), ours = colonyAt(state, to)?.owner === 'us';
  if (mined.length > 0) { state.belt.mines = state.belt.mines.filter((mine) => !mined.includes(mine)); events.push({ type: 'swept', rock: to, mines: mined }); }
  if (ours) return;
  light(rock, events);
  if (rock.salvage > 0) {
    state.credits += rock.salvage;
    events.push({ type: 'salvage', rock: to, credits: rock.salvage });
    rock.salvage = 0;
  }
  if (rock.find) { rock.find = false; events.push({ type: 'odd', rock: to }); }
  goBack(state, 'scout', to, back, events);
}
/** Home again, or to Anvil when home has gone in the meantime. */
function goBack(state: GameState, kind: 'scout' | 'settlers', from: number, home: number, events: GameEvent[], people = 0): void {
  const to = colonyAt(state, home)?.owner === 'us' ? home : 0;
  if (kind === 'scout') sendOff(state, { kind, side: 'us', from, to, due: state.tick + ticksTo(state, from, to, SCOUT.speed), load: {} }, events);
  else sendOff(state, { kind, side: 'us', from, to, due: state.tick + ticksTo(state, from, to, SETTLERS.speed), load: { people, kit: false, struck: false } }, events);
}

/** Seen from afar, a rock may still have something odd on it that nobody has been to look at. */
function lookRound(rock: BeltRock, events: GameEvent[]): void {
  if (!rock.find) return;
  rock.find = false;
  events.push({ type: 'odd', rock: rock.id });
}
function landSettlers(state: GameState, { from, to, load }: Extract<Journey, { kind: 'settlers' }>, events: GameEvent[]): void {
  const rock = beltRock(state, to), there = colonyAt(state, to);
  const { people, kit } = load;
  if (there?.owner === 'us') {
    there.people += people;
    events.push({ type: 'movedIn', rock: to, people });
  } else if (!kit) goBack(state, 'settlers', to, from ?? 0, events, people);
  else if (rock === undefined || rock.owner !== null) {
    // Somebody was quicker. The kit was never unpacked.
    state.credits += SETTLERS.kit;
    events.push({ type: 'late', rock: to });
    goBack(state, 'settlers', to, from ?? 0, events, people);
  } else {
    addColony(state, newColony(to, 'us', siteOf(state, rock), people, state.nextId));
    state.nextId += 1;
    events.push({ type: 'settled', rock: to });
    lookRound(rock, events);
  }
}

/** Whoever flies through an old minefield loses something in it: settlers one of their number, and a freighter half its load. */
function crossMines(state: GameState, events: GameEvent[]): void {
  if (state.belt.mines.length === 0) return;
  state.belt.journeys = state.belt.journeys.map((trip) => {
    if (trip.side !== 'us' || trip.from === null || (trip.kind !== 'settlers' && trip.kind !== 'freighter') || trip.load.struck) return trip;
    const a = beltRock(state, trip.from), b = beltRock(state, trip.to), [mine] = minesBetween(state, trip.from, trip.to);
    if (a === undefined || b === undefined || mine === undefined) return trip;
    const x = b.x - a.x, y = b.y - a.y, along = Math.max(0.1, Math.min(0.9, ((mine.x - a.x) * x + (mine.y - a.y) * y) / (x * x + y * y)));
    // The first field on the way is the one that counts, as it is crossed. On a slow orbit the place moves a little, so that a tick may be skipped or come twice.
    const past = state.tick - Math.floor(trip.left + (trip.due - trip.left) * along);
    if (past < 0 || past > 2) return trip;
    const hit = (people: number, crates: number, tank = false): void => { events.push({ type: 'mined', at: { x: a.x + x * along, y: a.y + y * along }, people, crates, tank }); };
    if (trip.kind === 'settlers') { const people = Math.max(1, trip.load.people - 1); hit(trip.load.people - people, 0); return { ...trip, load: { ...trip.load, people, struck: true } }; }
    const [halved, lost] = halve(trip.load);
    if (lost > 0 || halved.tank !== null) hit(0, lost, halved.tank !== null);
    return { ...trip, load: halved };
  });
}

/** Rocks of ours whose command centre has gone. Whoever is left comes home to Anvil. */
function giveUp(state: GameState, events: GameEvent[]): void {
  for (const colony of homes(state)) {
    if (colony.rock === 0 || colony.buildings.some((b) => b.kind === 'command')) continue;
    state.rocks = state.rocks.filter((other) => other !== colony) as GameState['rocks'];
    for (const mine of state.belt.routes) mine.sold ||= mine.from === colony.rock || mine.to === colony.rock;
    const rock = beltRock(state, colony.rock);
    if (rock !== undefined) rock.owner = null;
    // It lies beside us as before, but it is no part of our place any more.
    state.joining.pieces = state.joining.pieces.filter((piece) => piece.rock !== colony.rock);
    events.push({ type: 'given up', rock: colony.rock });
    if (colony.people > 0) goBack(state, 'settlers', colony.rock, 0, events, colony.people);
  }
}

/** Anvil's people leave on the hauler when air or water is short. Those of other rocks go on the same day. */
function leave(state: GameState, events: GameEvent[]): void {
  for (const colony of homes(state)) {
    const s = supply(state, colony), people = colony.people - Math.min(s.air, s.water);
    if (colony.rock === 0 || people <= 0 || colony.short < RESERVE_DAYS * DAY) continue;
    colony.people -= people;
    colony.short = 0;
    events.push({ type: 'left', rock: colony.rock, people });
  }
}

/** How far out a place is on a slow orbit, as the map is wide. */
const outOf = ({ x, y }: Point): number => distance({ x: x - 50, y: (y - 66) / TALL }, { x: 0, y: 0 });
/** Where something that lies still will be in so many ticks. On a slow orbit everything goes round the middle, and the inner rocks overtake the outer ones. */
export function drifted({ belt: { shape: kind } }: GameState, place: Point, ticks = 1): Point {
  if (kind !== 'orbit') return place;
  const x = place.x - 50, y = (place.y - 66) / TALL, turn = (((0.016 * ORBITS[2].across) / Math.max(1, outOf(place))) / DAY) * ticks, c = cos(turn), s = sin(turn);
  return { x: 50 + x * c - y * s, y: 66 + (x * s + y * c) * TALL };
}
/** The nearest place to this one where Anvil can lie for good. On a slow orbit it must not be carried off the map later. */
export function inside({ belt: { shape: kind } }: GameState, { x, y }: Point): Point {
  const out = outOf({ x, y }), p = out <= ORBITS[2].across ? 1 : ORBITS[2].across / out;
  return kind === 'orbit' ? { x: 50 + (x - 50) * p, y: 66 + (y - 66) * p } : { x: Math.max(EDGE, Math.min(100 - EDGE, x)), y: Math.max(EDGE, Math.min(140 - EDGE, y)) };
}
function drift(state: GameState): void {
  if (state.belt.shape !== 'orbit') return;
  // Whoever burns engines goes their own way.
  for (const rock of state.belt.map) if (rock.id !== 0 || state.burn.flight === null) Object.assign(rock, drifted(state, rock));
}

/** For whoever has never had a second rock: head office will lend one, if the contract says so. */
export function promise(state: GameState): void {
  const { lends } = contractOf(state);
  if (lends !== undefined) state.belt.lends = (lends - 1) * DAY;
}
/** The nearest rock that is free, with people on it, and a freighter to bring its ore home. */
function lend(state: GameState, events: GameEvent[]): void {
  const { belt: { lends, map } } = state, [anvil] = map;
  if (lends === null || state.tick < lends || anvil === undefined) return;
  state.belt.lends = null;
  const rock = map.filter((other) => other.owner === null && !isWreck(other) && coming(state, other.id) === 0).sort((a, b) => distance(a, anvil) - distance(b, anvil))[0];
  if (rock === undefined) return;
  addColony(state, newColony(rock.id, 'us', siteOf(state, rock), SETTLERS.people, state.nextId));
  state.nextId += 1;
  state.belt.routes.push(newRoute(state, rock.id, 0, 'ore', true));
  state.nextId += 1;
  events.push({ type: 'lent', rock: rock.id });
  lookRound(rock, events);
}

/** Takes the missing ore out of Anvil, and leaves something plainer there. */
function hide(state: GameState): void {
  const missing = contractOf(state).belt?.missing, [anvil] = state.rocks;
  if (missing !== undefined) anvil.site = { ...anvil.site, seams: anvil.site.seams.map((seam) => (seam === missing ? 'verdite' : seam)) };
}

const place = { x: number, y: number };
const rock = shape<BeltRock>({
  ...place, id: count, name: text, look: one(...LOOKS), owner: one(null, 'us', 'kryll', 'hollum', 'grund'), seen: flag, rich: list(one(...ORES)), ice: flag, find: flag, salvage: count, broken: flag,
});

export const belt: System = {
  slice: {
    name: 'belt',
    // Put together only when a save is read, because these files import one another.
    whole: (value) => shape<BeltState>({
      shape: one(null, ...SHAPES), map: list(rock), journeys: list(journey), reached: list(text), mines: list(shape<Point>(place)), routes: list(route), ambush: orNull(ambush), seeker: orNull(seeker), lends: orNull(count),
    })(value),
    entries: { map: { seen: false, rich: [], ice: false, find: false, salvage: 0, broken: false }, journeys: {}, routes: { lent: false, sold: false, aboard: null } },
  },
  start(state) {
    const plan = contractOf(state).belt, { rules } = state;
    state.belt = { shape: null, map: [], journeys: [], reached: [], mines: [], routes: [], ambush: null, seeker: null, lends: null };
    if (plan === undefined) return;
    Object.assign(state.belt, dealMap(state.seed, plan, rules));
    if (rules.minefield) state.belt.mines = dealMines(state.seed, state.belt.map);
    if (plan.seeker !== undefined) state.belt.seeker = { next: plan.seeker.from * DAY, looked: [] };
    plan.rivals.forEach(({ who, strength }, n) => { addColony(state, newRival(state, n + 1, who, strength)); });
    dark(state).slice(0, rules.scannedRocks).forEach((found) => { found.seen = true; });
    hide(state);
  },
  // The colony may have dealt Anvil again, round the craters it came with.
  carryIn: hide,
  apply(state, command, events) {
    switch (command.type) {
      case 'scout': {
        const trip = scoutTrip(state, command.rock, command.to);
        if (trip.trouble === null && colonyAt(state, command.rock)?.owner === 'us') send(state, 'scout', command, trip, events);
        return true;
      }
      case 'settle': case 'move': {
        const trip = command.type === 'settle' ? settleTrip(state, command.rock, command.to) : moveTrip(state, command.rock, command.to), home = colonyAt(state, command.rock);
        if (trip.trouble !== null || home === undefined) return true;
        if (command.type === 'settle') state.credits -= SETTLERS.kit;
        home.people -= trip.people;
        send(state, 'settlers', command, trip, events, command.type === 'settle');
        return true;
      }
      case 'freight': {
        const { rock: from, to, cargo } = command, trip = freightTrip(state, from, to, cargo);
        if (trip.trouble !== null) return true;
        state.credits -= trip.credits;
        state.belt.routes.push(newRoute(state, from, to, cargo, false));
        events.push({ type: 'freighter', route: state.nextId });
        state.nextId += 1;
        return true;
      }
      case 'hold': case 'sell': {
        const mine = state.belt.routes.find(({ id }) => id === command.route);
        if (mine === undefined || mine.sold) return true;
        if (command.type === 'hold') mine.held = !mine.held;
        else {
          mine.sold = true;
          state.credits += resale(mine);
        }
        events.push({ type: 'freighter', route: mine.id });
        return true;
      }
      case 'effect':
        if (!('scan' in command.effect)) return false;
        dark(state).slice(0, command.effect.scan).forEach((found) => { light(found, events); });
        events.push(command);
        return true;
      default: return false;
    }
  },
  step(state, events) {
    if (state.belt.map.length === 0) return;
    drift(state);
    crossMines(state, events);
    moveJourneys(state, events);
    for (const event of [...events]) {
      if (event.type === 'visitOver') leave(state, events);
      if (event.type !== 'arrived' || event.journey.side !== 'us') continue;
      if (event.journey.kind === 'scout') look(state, event.journey, events);
      if (event.journey.kind === 'settlers') landSettlers(state, event.journey, events);
    }
    giveUp(state, events);
    lend(state, events);
    runFreight(state, events);
    seek(state, events);
    if (state.tick % DAY === 0) for (const colony of state.rocks) if (colony.owner !== 'us') rebuild(state, colony);
  },
};
