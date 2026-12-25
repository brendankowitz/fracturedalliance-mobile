/** Every hull there is, ours and theirs, and what can be bolted onto one. The numbers here are balance, and nothing else repeats one. */
import type { Point } from './board';
import { TICKS_PER_SECOND } from './content';
import type { GameState, Rival, Ship, Side } from './state';

const PER_TICK = 1 / TICKS_PER_SECOND;

export interface HullStats {
  readonly hp: number;
  /** Ground units a second. */
  readonly speed: number;
  /** Radians a tick. */
  readonly turn: number;
  readonly range: number;
  /** How far off its nose a target may be when it fires. */
  readonly aim: number;
  /** Ticks between two shots at a ship. */
  readonly every: number;
  /** What one shot takes off a ship. A building hit is always one hit. */
  readonly damage: number;
}

/** The hulls as they fly in a contract without a map. Those were released first, so they fly as they always did. */
export const HULLS = {
  /** Whoever sends it. What it looks like follows from its side. */
  raider: { hp: 10, speed: 84, turn: 1.7 * PER_TICK, range: 100, aim: 0.16, every: 16, damage: 1 },
  scout: { hp: 1, speed: 118, turn: 2.4 * PER_TICK, range: 125, aim: 0.3, every: 16, damage: 1 },
  fighter: { hp: 10, speed: 104, turn: 2.1 * PER_TICK, range: 125, aim: 0.24, every: 12, damage: 1 },
  bastion: { hp: 34, speed: 56, turn: 1.1 * PER_TICK, range: 140, aim: 0.3, every: 10, damage: 1 },
  contempt: { hp: 240, speed: 40, turn: 0.7 * PER_TICK, range: 420, aim: 0.12, every: 4, damage: 3 },
} as const satisfies Readonly<Record<string, HullStats>>;
export type Hull = keyof typeof HULLS;
export const HULL_NAMES = Object.keys(HULLS) as readonly Hull[];

/** What a ship looks like. A raider's look says who sent it. */
export type Look = Exclude<Hull, 'raider'> | 'raider' | 'odo' | 'grund' | 'helion';
const RAIDERS: Readonly<Record<Side, Look>> = { us: 'raider', kryll: 'raider', hollum: 'odo', grund: 'grund', helion: 'helion' };
/** Whoever has sent ships to help us flies them on our side, in their own colours. */
export const lookOf = ({ hull, side, colours }: Pick<Ship, 'hull' | 'side' | 'colours'>, helper: Rival | null = null): Look => (hull === 'raider' ? RAIDERS[side === 'us' ? colours ?? helper ?? side : side] : hull);

export interface WarStats extends HullStats {
  /** How close it comes before it turns away. */
  readonly pass: number;
  /** Half its length in the picture. The big ones are never flown over. */
  readonly reach: number;
  /** How near a rocket or a ram must come to touch it. */
  readonly size: number;
  /** How often a shot at it finds it. */
  readonly hit: number;
  /** Its size in the picture, as a share of its frame on the board. */
  readonly scale: number;
  /** Where its shots leave, as shares of the model: ahead, to the right, and up. */
  readonly muzzles: readonly (readonly [number, number, number])[];
}
/** The same ships in a war, where they fight one another. */
export const WAR: Readonly<Record<Look, WarStats>> = {
  scout: { hp: 18, speed: 116, turn: 2.7 * PER_TICK, range: 150, aim: 0.22, every: 14, damage: 1, pass: 44, reach: 20, size: 20, hit: 0.55, scale: 0.92, muzzles: [[0.5, 0.06, 0.1], [0.5, -0.06, 0.1]] },
  fighter: { hp: 28, speed: 104, turn: 2.3 * PER_TICK, range: 160, aim: 0.2, every: 12, damage: 1, pass: 48, reach: 20, size: 22, hit: 0.6, scale: 0.7, muzzles: [[0.157, 0.46, 0.11], [0.157, -0.46, 0.11], [0.035, 0.58, 0.11], [0.035, -0.58, 0.11]] },
  bastion: { hp: 80, speed: 46, turn: 1.1 * PER_TICK, range: 215, aim: 0.42, every: 12, damage: 1.5, pass: 110, reach: 44, size: 34, hit: 0.95, scale: 0.68, muzzles: [[1.33, 0, 0.6], [0.35, 0, 0.6], [0.05, 0.45, 0.45], [0.05, -0.45, 0.45]] },
  raider: { hp: 18, speed: 92, turn: 2 * PER_TICK, range: 140, aim: 0.18, every: 16, damage: 1, pass: 50, reach: 20, size: 22, hit: 0.65, scale: 0.72, muzzles: [[0.6, 0.25, 0.1], [0.6, -0.25, 0.1]] },
  odo: { hp: 20, speed: 86, turn: 1.9 * PER_TICK, range: 140, aim: 0.2, every: 15, damage: 1, pass: 50, reach: 20, size: 22, hit: 0.65, scale: 0.68, muzzles: [[0.365, 0.52, 0.2], [0.47, -0.6, 0.22]] },
  grund: { hp: 44, speed: 54, turn: 1.2 * PER_TICK, range: 170, aim: 0.3, every: 18, damage: 2, pass: 80, reach: 30, size: 30, hit: 0.9, scale: 0.68, muzzles: [[0.34, 0.68, 0.38], [0.34, -0.68, 0.38]] },
  helion: { hp: 28, speed: 92, turn: 2 * PER_TICK, range: 160, aim: 0.2, every: 12, damage: 1, pass: 60, reach: 32, size: 26, hit: 0.75, scale: 0.68, muzzles: [[1.035, 0.2, 0.15], [1.035, -0.2, 0.15]] },
  contempt: { ...HULLS.contempt, pass: 90, reach: 74, size: 52, hit: 1, scale: 0.86, muzzles: [[1.8, 0.13, 0.2], [1.8, -0.13, 0.2]] },
};

export type CraftHull = 'scout' | 'fighter' | 'bastion';
export interface CraftDef { readonly name: string; readonly cost: number; readonly days: number; readonly mounts: number; readonly job: string }
/** What we can build. */
export const CRAFTS: Readonly<Record<CraftHull, CraftDef>> = {
  scout: { name: 'Scout', cost: 180, days: 2, mounts: 1, job: 'Quick, and easily hurt.' },
  fighter: { name: 'Fighter', cost: 380, days: 3, mounts: 2, job: 'Fast and cheap.' },
  bastion: { name: 'Bastion', cost: 1100, days: 6, mounts: 4, job: 'Slow and tough. Holds the line.' },
};
export const CRAFT_HULLS = Object.keys(CRAFTS) as readonly CraftHull[];

export const PART_NAMES = ['gun', 'rack', 'shield', 'overdrive', 'ram'] as const;
export type Part = (typeof PART_NAMES)[number];
export interface PartDef { readonly name: string; readonly cost: number; readonly does: string }
export const PARTS: Readonly<Record<Part, PartDef>> = {
  gun: { name: 'Twin gun', cost: 180, does: 'Doubles its fire.' },
  rack: { name: 'Rack', cost: 260, does: '4 missiles, once a battle.' },
  shield: { name: 'Shield', cost: 340, does: 'Soaks up 12 damage, then rests.' },
  overdrive: { name: 'Overdrive', cost: 220, does: 'A third faster, and nimbler.' },
  ram: { name: 'Drill ram', cost: 160, does: 'Flies straight into them.' },
};
/** What a part does under the rules of this game. */
export const partDoes = ({ rules }: GameState, part: Part): string => (part === 'rack' && rules.rackVolleys > 1 ? '4 missiles, twice a battle.' : PARTS[part].does);
export const GUN_ADDS = 1;
export const SHIELD_PART = { takes: 12, rest: 6 * TICKS_PER_SECOND } as const;
export const RACK = { missiles: 4, damage: 3 } as const;
export const OVERDRIVE = { speed: 1.33, turn: 1.25 } as const;
/** `dents` is the share of it that the gunship feels, whether its vents are open or not. A drill cannot find them. */
export const RAM = { damage: 12, dents: 0.05, hurts: 2 } as const;
export const fitted = (parts: readonly Part[], part: Part): number => parts.filter((p) => p === part).length;

/** Puts a ship together for a contract without a map. Only the caller decides which rock it flies over. */
export function newShip(state: GameState, side: Side, hull: Hull, at: Point & { readonly heading: number }, volleys = 0, target: number | null = null): Ship {
  const { hp, speed } = HULLS[hull], ours = side === 'us', id = state.nextId;
  state.nextId += 1;
  return shipOf({ id, side, hull }, { hp: hp * (ours ? state.rules.shipHull : 1), speed: speed * (ours ? state.rules.shipSpeed : 1) }, at, volleys, target);
}
function shipOf(who: Pick<Ship, 'id' | 'side' | 'hull' | 'colours'>, { hp, speed }: { readonly hp: number; readonly speed: number }, { x, y, heading }: Point & { readonly heading: number }, volleys: number, target: number | null): Ship {
  return {
    ...who, flagship: false, x, y, heading, volleys, target, mode: 'attack', cool: 0, coast: 0, speed, hp,
    parts: [], most: hp, shield: 0, rest: 0, racks: 0, spin: 0, foe: null, way: { x, y }, charge: 0, vent: 0,
  };
}

/** How fast a ship flies in a war when nothing slows it. */
export function cruise(state: GameState, ship: Pick<Ship, 'hull' | 'side' | 'parts' | 'colours'>): number {
  return WAR[lookOf(ship)].speed * (fitted(ship.parts, 'overdrive') > 0 ? OVERDRIVE.speed : 1) * (ship.side === 'us' ? state.rules.shipSpeed : 1);
}
export const hullOf = (state: GameState, ship: Pick<Ship, 'hull' | 'side' | 'colours'>): number => WAR[lookOf(ship)].hp * (ship.side === 'us' ? state.rules.shipHull : 1);

/** How often a ship can fire its racks in one raid. */
export const racksOf = (state: GameState, parts: readonly Part[]): number => (fitted(parts, 'rack') > 0 ? state.rules.rackVolleys : 0);

/** Puts a ship together for a war. */
export function newWarship(state: GameState, side: Side, hull: Hull, at: Point & { readonly heading: number }, { id, parts = [], hp, volleys = 0, mode = 'attack', colours }: { readonly id?: number; readonly colours?: Side; readonly parts?: readonly Part[]; readonly hp?: number; readonly volleys?: number; readonly mode?: Ship['mode'] } = {}): Ship {
  const own = id ?? state.nextId, who = { hull, side, ...(colours === undefined ? {} : { colours }) }, most = hullOf(state, who);
  if (id === undefined) state.nextId += 1;
  return {
    ...shipOf({ id: own, ...who }, { hp: hp ?? most, speed: cruise(state, { ...who, parts }) }, at, volleys, null),
    parts, most, mode, shield: fitted(parts, 'shield') * SHIELD_PART.takes, racks: racksOf(state, parts),
  };
}
