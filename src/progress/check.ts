/** Whether a contract read from a save is whole. Every field is looked at, because one bad one can stop the game for good. */
import { CELLS } from '@game/board';
import { count, flag, isRecord, isWhole, list, number, one, orNull, shape, upTo, type Check, type Checks } from '@game/check';
import { BUILD_TICKS, KINDS, LOAN, ORES, SHIELD, type Ore } from '@game/content';
import { CONTRACTS, type ContractId } from '@game/contracts';
import { newGame } from '@game/newGame';
import { STANDARD } from '@game/rules';
import type { Building, Colony, GameState, Price, Ship, Shot, Slices } from '@game/state';
import { SYSTEMS } from '@game/systems';

export const isSeed = (value: unknown): value is number => isWhole(value, 0, 0xffffffff);
/** A contract that can be played in this version of the game. */
export const isContract = (value: unknown): value is ContractId => typeof value === 'string' && Object.hasOwn(CONTRACTS, value) && CONTRACTS[value as ContractId].ready;

const perOre = (check: Check): Check => shape<Record<Ore, unknown>>({ greyline: check, ember: check, verdite: check, nightglass: check });
const owner = one('us', 'kryll', 'hollum', 'grund'), cell = upTo(CELLS - 1);

const point = { x: number, y: number };
const level: Check = (value) => number(value) && Number(value) > 0;
const price = shape<Price>({ level, history: (value) => list(level)(value) && (value as unknown[]).length > 0 });
const building = shape<Building>({
  id: count, kind: one(...KINDS), cell, built: upTo(BUILD_TICKS), hurt: flag, on: flag, aim: number, cool: count, dug: count, hits: upTo(SHIELD.hits), restUntil: count,
});
const ship = shape<Ship>({
  ...point, id: count, side: owner, heading: number, speed: number, hp: number, cool: number, volleys: number,
  mode: one('attack', 'away', 'leave'), target: orNull(count), coast: number,
});
const shot = shape<Shot>({ side: owner, from: shape(point), to: shape(point), target: count, life: number, age: number });
const colony = shape<Colony>({
  rock: count, owner, people: count, stores: perOre(count), buildings: list(building), short: count,
  site: shape<Colony['site']>({ seams: (value) => list(one(null, 'ice', ...ORES))(value) && (value as unknown[]).length === CELLS, craters: list(cell) }),
  tanks: shape<Colony['tanks']>({ air: count, water: count }), alert: flag, focus: orNull(count), ships: list(ship), shots: list(shot),
});
const run = shape<Omit<GameState, keyof Slices>>({
  version: one(2), mode: one('contract', 'quick'), contract: isContract, seed: isSeed, rng: isSeed, tick: count, nextId: count, credits: number,
  rules: shape(Object.fromEntries(Object.entries(STANDARD).map(([key, usual]) => [key, typeof usual === 'boolean' ? flag : number])) as Checks<typeof STANDARD>),
  shipped: count, shippedOf: perOre(count), prices: perOre(price), loan: shape<GameState['loan']>({ taken: flag, owed: upTo(LOAN.crates) }),
  rocks: (value) => list(colony)(value) && (value as unknown[]).length > 0, result: one(null, 'won', 'lost'),
});

const differ = (values: readonly number[]): boolean => new Set(values).size === values.length;

function isRun(value: unknown): value is GameState {
  if (!run(value) || !isRecord(value) || !SYSTEMS.every(({ slice }) => slice === undefined || slice.whole(value[slice.name]))) return false;
  const state = value as unknown as GameState, ids = state.rocks.flatMap((c) => [...c.buildings, ...c.ships]).map((thing) => thing.id), [anvil] = state.rocks;
  return differ(ids) && ids.every((id) => id < state.nextId) && differ(state.rocks.map((c) => c.rock)) && state.rocks.every((c) => differ(c.buildings.map((b) => b.cell)))
    && state.raid.sent <= CONTRACTS[state.contract].raids.length && anvil.owner === 'us'
    // Only a lost colony has no command centre.
    && (state.result === 'lost' || anvil.buildings.some((b) => b.kind === 'command'));
}

/** Fields that a save has not got are those the game did not have yet when it was written. */
const fill = (saved: unknown, usual: object): object => ({ ...usual, ...(isRecord(saved) ? saved : {}) });

/** Reads a contract half played, or null when anything in it is wrong. */
export function readRun(saved: unknown): GameState | null {
  if (!isRecord(saved) || !isContract(saved['contract']) || !isSeed(saved['seed'])) return null;
  const fresh = newGame(saved['contract'], saved['seed']), whole: Record<string, unknown> = { ...saved, rules: fill(saved['rules'], STANDARD) };
  for (const { slice } of SYSTEMS) if (slice !== undefined) whole[slice.name] = fill(saved[slice.name], fresh[slice.name]);
  return isRun(whole) ? whole : null;
}
