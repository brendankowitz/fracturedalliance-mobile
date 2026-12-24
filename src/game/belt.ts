/**
 * The belt map: where the rocks are, whose they are, and what is on its way between them.
 * Not built yet: scouting, settling and freight, which own the first three kinds of journey.
 */
import { dealSite, distance, type Point, type Site } from './board';
import { count, flag, list, number, one, shape, text } from './check';
import { DAY, ORES, type Ore, type Seam } from './content';
import { journey, moveJourneys, type Journey } from './journeys';
import { newRival, rebuild } from './rival';
import { createRng, mixSeed } from './rng';
import { contractOf, type Colony, type GameState, type Owner, type Rival } from './state';
import type { System } from './systems';

/** What a contract says of its map. Contracts without one have no belt at all. */
export interface BeltPlan {
  /** How many, with Anvil and the rivals'. */
  readonly rocks: number;
  /** How well built each of them is, from 1 to 5. */
  readonly rivals: readonly { readonly who: Rival; readonly strength: number }[];
}

/** Rocks on the map as they are drawn. Each is a picture in design/art. */
const LOOKS = ['map-anvil', 'map-rock-1', 'map-rock-2', 'map-rock-3', 'map-rock-4', 'map-rock-5', 'map-rock-6', 'map-ice', 'map-core', 'map-wreck', 'map-tribunal'] as const;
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
}

export interface BeltState {
  /** Across from 0 to 100, and down from 0 to 140. Empty in a contract without a map. */
  map: BeltRock[];
  journeys: Journey[];
  /** Places we have got to, for a contract that asks for one. */
  reached: string[];
}
export type BeltCommand = never;
export type BeltEvent = never;

/** What each kind of journey of this system carries, and the check for it in a save. */
export type ScoutLoad = Readonly<Record<string, never>>;
export const scoutLoad = shape<ScoutLoad>({});
export interface SettlersLoad { readonly people: number }
export const settlersLoad = shape<SettlersLoad>({ people: count });
export interface FreighterLoad { readonly ore: Seam; readonly crates: number }
export const freighterLoad = shape<FreighterLoad>({ ore: one('ice', ...ORES), crates: count });

export const beltRock = (state: GameState, id: number): BeltRock | undefined => state.belt.map.find((rock) => rock.id === id);
/** How many days it takes from one rock to another, at so many steps of the map a day. */
export function daysTo(state: GameState, from: number, to: number, speed: number): number {
  const a = beltRock(state, from), b = beltRock(state, to);
  return a === undefined || b === undefined ? Infinity : distance(a, b) / speed;
}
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

const NAMES = ['Thimble', 'Ladle', 'Cinder', 'Button', 'Old Tooth', 'Kettle', 'Half Loaf', 'Nail', 'Candle', 'Doorstop', 'Spoon', 'Lantern'] as const;
const PLAIN_LOOKS = LOOKS.filter((look) => look.startsWith('map-rock-'));
/** Low in the middle, close to the thumb. */
const HOME: Point = { x: 50, y: 114 };

/** Deals the map from the seed alone, and never from the numbers that the rest of the game draws. */
function dealMap(seed: number, { rocks, rivals }: BeltPlan): BeltRock[] {
  const rng = createRng(mixSeed(seed, 0xbe17)), pick = (n: number): number => Math.floor(rng.next() * n);
  const places: Point[] = [HOME];
  while (places.length < rocks) {
    // Of a few throws, the one with the most room around it.
    const room = (at: Point): number => Math.min(...places.map((other) => distance(at, other)));
    const throws = Array.from({ length: 12 }, () => ({ x: 10 + pick(81), y: 10 + pick(121) }));
    places.push(throws.reduce((best, at) => (room(at) > room(best) ? at : best)));
  }
  // Rivals live furthest away. The rocks nobody has are rich in turn, so that every ore can be found on one of them.
  const far = places.slice(1).sort((a, b) => distance(b, HOME) - distance(a, HOME)), names = NAMES.map((name) => ({ name, at: rng.next() })).sort((a, b) => a.at - b.at);
  const wild = far.slice(rivals.length), icy = pick(wild.length), look = pick(PLAIN_LOOKS.length);
  return [
    { ...HOME, id: 0, name: 'Anvil', look: 'map-anvil', owner: 'us', seen: true, rich: [], ice: true },
    ...far.map((at, n): BeltRock => {
      const free = n - rivals.length, wet = free < 0 || free === icy || rng.next() < 0.4;
      return {
        ...at, id: n + 1, name: names[n % names.length]?.name ?? '', look: wet && free >= 0 ? 'map-ice' : PLAIN_LOOKS[(look + n) % PLAIN_LOOKS.length] ?? 'map-rock-1',
        owner: rivals[n]?.who ?? null, seen: free < 0, rich: free < 0 ? [] : [ORES[(ORES.length - 1 + free) % ORES.length] ?? 'nightglass'], ice: wet,
      };
    }),
  ];
}

const rock = shape<BeltRock>({
  id: count, name: text, x: number, y: number, look: one(...LOOKS), owner: one(null, 'us', 'kryll', 'hollum', 'grund'), seen: flag, rich: list(one(...ORES)), ice: flag,
});

export const belt: System = {
  // `journey` is in a file that needs this one, so it may not be here yet when this line is read.
  slice: { name: 'belt', whole: shape<BeltState>({ map: list(rock), journeys: list((entry) => journey(entry)), reached: list(text) }), entries: { map: { seen: false, rich: [], ice: false }, journeys: {} } },
  start(state) {
    const plan = contractOf(state).belt;
    state.belt = { map: plan === undefined ? [] : dealMap(state.seed, plan), journeys: [], reached: [] };
    plan?.rivals.forEach(({ who, strength }, n) => { addColony(state, newRival(state, n + 1, who, strength)); });
  },
  apply: () => false,
  step(state, events) {
    moveJourneys(state, events);
    if (state.tick % DAY === 0) for (const colony of state.rocks) if (colony.owner !== 'us') rebuild(state, colony);
  },
};
