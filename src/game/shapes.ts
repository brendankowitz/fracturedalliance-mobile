/**
 * The six shapes a belt can have, and the dealing of its rocks. Everything comes from the seed alone, and never from
 * the numbers that the rest of the game draws.
 */
import { cos, sin } from './angle';
import { distance, TAU, type Point } from './board';
import type { BeltPlan, BeltRock, RockLook } from './belt';
import { ORES, type Ore } from './content';
import { createRng, mixSeed, type Rng } from './rng';
import type { Rules } from './rules';

export const SHAPES = ['ring', 'clusters', 'drift', 'core', 'wrecks', 'orbit'] as const;
export type ShapeId = (typeof SHAPES)[number];

/** Places for Anvil, for each rival, and for the rocks that nobody has. */
interface Layout { readonly home: Point; readonly rivals: readonly Point[]; readonly wild: readonly Point[] }

const NAMES = ['Thimble', 'Ladle', 'Cinder', 'Button', 'Old Tooth', 'Kettle', 'Half Loaf', 'Nail', 'Candle', 'Doorstop', 'Spoon', 'Lantern'] as const;
const PLAIN_LOOKS: readonly RockLook[] = ['map-rock-1', 'map-rock-2', 'map-rock-3', 'map-rock-4', 'map-rock-5', 'map-rock-6'];
/** Low in the middle, close to the thumb. */
const HOME: Point = { x: 50, y: 118 };
const MIDDLE: Point = { x: 50, y: 66 };
/** Wrecks that a wreck field has beyond the rocks of the contract. */
const WRECKS = 3;

const around = (angle: number, across: number, down: number): Point => ({ x: MIDDLE.x + cos(angle) * across, y: MIDDLE.y + sin(angle) * down });
/** More places in a box, each the roomiest of a few throws. */
function scatter(rng: Rng, taken: readonly Point[], count: number, [left, top, right, bottom]: readonly [number, number, number, number]): Point[] {
  const places = [...taken];
  while (places.length < taken.length + count) {
    const room = (at: Point): number => Math.min(...places.map((other) => distance(at, other)));
    const throws = Array.from({ length: 30 }, () => ({ x: left + rng.next() * (right - left), y: top + rng.next() * (bottom - top) }));
    places.push(throws.reduce((best, at) => (room(at) > room(best) ? at : best)));
  }
  return places.slice(taken.length);
}
/** The furthest from Anvil first. */
const byFar = (places: readonly Point[]): Point[] => [...places].sort((a, b) => distance(b, HOME) - distance(a, HOME));

/** The way each slow orbit goes round: how far out, and how many rocks. Anvil is on the last one. */
export const ORBITS = [{ across: 10, share: 0.2 }, { across: 27, share: 0.34 }, { across: 43, share: 1 }] as const;
/** Orbits are taller than they are wide, like the map. */
export const TALL = 1.3;

const LAYOUTS: Readonly<Record<ShapeId, (rng: Rng, count: number, rivals: number) => Layout>> = {
  // Rocks circle an empty middle, and a rival is never next door.
  ring(rng, count, rivals) {
    const step = TAU / count;
    const all = Array.from({ length: count - 1 }, (_, n) => around(TAU / 4 + step * (n + 1 + (rng.next() - 0.5) * 0.3), 37, 52)), far = byFar(all);
    return { home: HOME, rivals: far.slice(0, rivals), wild: far.slice(rivals) };
  },
  // A long gap, and every rival beyond it.
  clusters(rng, count, rivals) {
    const wild = count - 1 - rivals, near = Math.ceil(wild / 2), home = { x: 50 + (rng.next() - 0.5) * 24, y: 122 };
    const ours = scatter(rng, [home], near, [12, 88, 88, 126]), theirs = byFar(scatter(rng, [], count - 1 - near, [12, 10, 88, 46]));
    return { home, rivals: theirs.slice(0, rivals), wild: [...theirs.slice(rivals), ...ours] };
  },
  // A line from one corner to the other. With two rivals, one of them holds the middle.
  drift(rng, count, rivals) {
    const line = Array.from({ length: count }, (_, n) => {
      const along = n / (count - 1), off = (n % 2 === 0 ? 9 : -9) + (rng.next() - 0.5) * 2;
      return { x: 13 + 74 * along + off * 0.8, y: 122 - 108 * along + off * 0.6 };
    });
    const last = count - 1, theirs = [last, Math.floor(last / 2)].slice(0, rivals), at = (n: number): Point => line[n] ?? MIDDLE;
    return { home: at(0), rivals: theirs.map(at), wild: byFar(line.filter((_, n) => n !== 0 && !theirs.includes(n))) };
  },
  // One huge rock, and all the others round it. The huge one is the last of the wild ones.
  core(rng, count, rivals) {
    const step = TAU / (count - 1);
    const far = byFar(Array.from({ length: count - 2 }, (_, n) => around(TAU / 4 + step * (n + 1 + (rng.next() - 0.5) * 0.2), 39, 52)));
    return { home: HOME, rivals: far.slice(0, rivals), wild: [...far.slice(rivals), { ...MIDDLE }] };
  },
  wrecks(rng, count, rivals) {
    const far = byFar(scatter(rng, [HOME], count - 1 + WRECKS, [10, 10, 90, 128]));
    return { home: HOME, rivals: far.slice(0, rivals), wild: far.slice(rivals) };
  },
  orbit(rng, count, rivals) {
    const inner = Math.round(count * ORBITS[0].share), middle = Math.round(count * ORBITS[1].share), many = [inner, middle, count - inner - middle];
    const [first, second, outer] = ORBITS.map(({ across }, n) => {
      const all = many[n] ?? 0, start = n === ORBITS.length - 1 ? TAU / 4 : rng.next() * TAU;
      return Array.from({ length: all }, (_, k) => around(start + (TAU / all) * k, across, across * TALL));
    });
    const [home = HOME, ...rest] = outer ?? [], far = byFar([...rest, ...second ?? [], ...first ?? []]);
    return { home, rivals: far.slice(0, rivals), wild: far.slice(rivals) };
  },
};

/** How far the courthouse is from Anvil, as near as the belt allows: about two weeks with one engine. At the far end the flight would be the whole contract. */
const COURT = 75;
/** A rival changes places with a rock that is as far from Anvil as they should be. The huge one in the middle stays where it is. */
function nearer(layout: Layout, core: number, n: number, away: number): Layout {
  const off = (at: Point): number => Math.abs(distance(at, layout.home) - away), far = layout.rivals[n] ?? MIDDLE;
  const place = layout.wild.filter((_, n) => n !== core).reduce((best, at) => (off(at) < off(best) ? at : best), far);
  return { ...layout, rivals: layout.rivals.map((at) => (at === far ? place : at)), wild: layout.wild.map((at) => (at === place ? far : at)) };
}

function shuffled<T>(rng: Rng, list: readonly T[]): T[] {
  return list.map((thing) => ({ thing, at: rng.next() })).sort((a, b) => a.at - b.at).map(({ thing }) => thing);
}

/** What the belt is like, and its rocks. The first is Anvil, then the rivals' in the order of the plan. */
export function dealMap(seed: number, plan: BeltPlan, rules: Rules): { shape: ShapeId; map: BeltRock[] } {
  const rng = createRng(mixSeed(seed, 0xbe17)), shape = plan.shape ?? SHAPES[Math.floor(rng.next() * SHAPES.length)] ?? 'ring', mirror = rng.next() < 0.5;
  const dealt = LAYOUTS[shape](rng, plan.rocks, plan.rivals.length), core = shape === 'core' ? dealt.wild.length - 1 : -1;
  const layout = plan.rivals.reduce((now, { court, away = court === true ? COURT : undefined }, n) => (away === undefined ? now : nearer(now, core, n, away)), dealt), names = shuffled(rng, NAMES), looks = shuffled(rng, PLAIN_LOOKS);
  const put = ({ x, y }: Point): Point => ({ x: mirror ? 100 - x : x, y });
  const { wild } = layout;

  // A wreck is no place to live. The rest have room for every ore, and two of them for nightglass: one near Anvil, and one on the far half.
  const wrecked = new Set(shape === 'wrecks' ? shuffled(rng, wild.map((_, n) => n)).slice(0, WRECKS) : []);
  const living = shuffled(rng, wild.map((_, n) => n).filter((n) => n !== core && !wrecked.has(n)));
  const reach = (n: number): number => distance(wild[n] ?? HOME, layout.home), order = [...living].sort((a, b) => reach(a) - reach(b)), half = Math.ceil(order.length / 2);
  const violet = [order[Math.floor(rng.next() * 2)], order[half + Math.floor(rng.next() * (order.length - half))]];
  const others = shuffled(rng, ORES.filter((ore) => ore !== 'nightglass')), plain = living.filter((n) => !violet.includes(n));
  const richIn = (n: number): readonly Ore[] => (n === core ? ORES : wrecked.has(n) ? [] : violet.includes(n) ? ['nightglass'] : [others[plain.indexOf(n) % others.length] ?? 'greyline']);
  // Nightglass likes a dry rock. Somebody near always has ice.
  const icy = plain[0], wet = (n: number): boolean => rules.moreIce > 0 || n === icy || n === core || rng.next() < (violet.includes(n) ? 0.2 : 0.4);
  const odd = new Set(shuffled(rng, wild.map((_, n) => n).filter((n) => n !== core)).slice(0, shape === 'wrecks' ? 3 : 2));

  const rock = (at: Point, id: number, more: Pick<BeltRock, 'look' | 'owner' | 'seen' | 'rich' | 'ice' | 'find' | 'salvage'>): BeltRock => ({ ...put(at), id, name: names[id - 1] ?? 'Anvil', broken: false, ...more });
  const map = [
    { ...rock(layout.home, 0, { look: 'map-anvil', owner: 'us', seen: true, rich: [], ice: true, find: false, salvage: 0 }), name: 'Anvil' },
    ...layout.rivals.map((at, n) => {
      const { who = null, court = false, dock = false } = plan.rivals[n] ?? {}, theirs = rock(at, n + 1, { look: court ? 'map-tribunal' : dock ? 'map-harbour' : looks[n] ?? 'map-rock-1', owner: who, seen: true, rich: [], ice: true, find: false, salvage: 0 });
      return court ? { ...theirs, name: 'Tribunal' } : dock ? { ...theirs, name: 'The harbour', ice: false } : theirs;
    }),
    ...wild.map((at, n) => {
      const ice = !wrecked.has(n) && wet(n), look = looks[(n + layout.rivals.length) % looks.length] ?? 'map-rock-1';
      return rock(at, n + 1 + layout.rivals.length, {
        look: n === core ? 'map-core' : wrecked.has(n) ? 'map-wreck' : ice && !violet.includes(n) ? 'map-ice' : look,
        owner: null, seen: false, rich: richIn(n), ice, find: odd.has(n), salvage: wrecked.has(n) ? 80 + Math.floor(rng.next() * 7) * 10 : 0,
      });
    }),
  ];
  return { shape, map };
}

/** The ways that lie between neighbours: two rocks have one when no third is closer to both. */
export function lanes(map: readonly BeltRock[]): (readonly [BeltRock, BeltRock])[] {
  return map.flatMap((a, n) => map.slice(n + 1).filter((b) => !map.some((c) => c !== a && c !== b && Math.max(distance(a, c), distance(b, c)) < distance(a, b))).map((b) => [a, b] as const));
}
const halfway = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
/** Old minefields lie on some of the ways, and never on all of them. */
export function dealMines(seed: number, map: readonly BeltRock[]): Point[] {
  const rng = createRng(mixSeed(seed, 0x313e)), all = shuffled(rng, lanes(map));
  return all.slice(0, Math.max(2, Math.floor(all.length * 0.4))).map(([a, b]) => halfway(a, b));
}
