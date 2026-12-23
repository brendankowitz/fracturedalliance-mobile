/** Whether a contract read from a save is whole. Every field is looked at, because one bad one can stop the game for good. */
import { CELLS } from '@game/board';
import { BUILD_TICKS, CONTRACTS, KINDS, LOAN, ORES, SHIELD, type ContractId, type Ore } from '@game/content';
import type { Building, GameState, Price, Ship, Shot } from '@game/state';

type Check = (value: unknown) => boolean;
/** One check for every field, so that a new field cannot be forgotten here. */
type Checks<T> = Readonly<Record<keyof T, Check>>;

export const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
export const isWhole = (value: unknown, from = 0, to = Number.MAX_SAFE_INTEGER): value is number => Number.isSafeInteger(value) && Number(value) >= from && Number(value) <= to;
export const isSeed = (value: unknown): value is number => isWhole(value, 0, 0xffffffff);
export const isContract = (value: unknown): value is ContractId => typeof value === 'number' && Object.hasOwn(CONTRACTS, value);

const number: Check = (value) => Number.isFinite(value);
const flag: Check = (value) => typeof value === 'boolean';
const count: Check = (value) => isWhole(value);
const upTo = (most: number): Check => (value) => isWhole(value, 0, most);
const cell = upTo(CELLS - 1);
const one = (...of: readonly unknown[]): Check => (value) => of.includes(value);
const or = (nothing: null, check: Check): Check => (value) => value === nothing || check(value);
const list = (check: Check): Check => (value) => Array.isArray(value) && value.every(check);
const shape = <T>(checks: Checks<T>): Check => (value) => isRecord(value) && Object.entries<Check>(checks).every(([key, check]) => check(value[key]));
const perOre = (check: Check): Check => shape<Record<Ore, unknown>>({ greyline: check, ember: check, verdite: check, nightglass: check });

const point = { x: number, y: number };
const level: Check = (value) => number(value) && Number(value) > 0;
const price = shape<Price>({ level, history: (value) => list(level)(value) && (value as unknown[]).length > 0 });
const building = shape<Building>({
  id: count, kind: one(...KINDS), cell, built: upTo(BUILD_TICKS), hurt: flag, on: flag, aim: number, cool: count, dug: count, hits: upTo(SHIELD.hits), restUntil: count,
});
const ship = shape<Ship>({
  ...point, id: count, side: one('kryll', 'ours'), heading: number, speed: number, hp: number, cool: number, volleys: number,
  mode: one('attack', 'away', 'leave'), target: or(null, count), coast: number,
});
const shot = shape<Shot>({ side: one('kryll', 'ours'), from: shape(point), to: shape(point), target: count, life: number, age: number });
const run = shape<GameState>({
  version: one(1), contract: isContract, seed: isSeed, rng: isSeed,
  site: shape<GameState['site']>({ seams: (value) => list(one(null, 'ice', ...ORES))(value) && (value as unknown[]).length === CELLS, craters: list(cell) }),
  tick: count, nextId: count, credits: number, people: count, shipped: count, short: count,
  stores: perOre(count), prices: perOre(price), buildings: list(building),
  tanks: shape<GameState['tanks']>({ air: count, water: count }), loan: shape<GameState['loan']>({ taken: flag, owed: upTo(LOAN.crates) }),
  alert: flag, focus: or(null, count), raids: count, ships: list(ship), shots: list(shot), result: one(null, 'won', 'lost'),
});

const differ = (values: readonly number[]): boolean => new Set(values).size === values.length;

export function isRun(value: unknown): value is GameState {
  if (!run(value)) return false;
  const state = value as GameState, ids = [...state.buildings, ...state.ships].map((thing) => thing.id);
  return differ(ids) && ids.every((id) => id < state.nextId) && differ(state.buildings.map((b) => b.cell))
    && state.raids <= CONTRACTS[state.contract].raids.length
    // Only a lost colony has no command centre.
    && (state.result === 'lost' || state.buildings.some((b) => b.kind === 'command'));
}
