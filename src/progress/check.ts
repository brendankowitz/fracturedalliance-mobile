/** Whether a contract read from a save is whole. Every field is looked at, because one bad one can stop the game for good. */
import { WARHEADS } from '@game/barrage';
import { CELLS } from '@game/board';
import { count, flag, isRecord, isWhole, list, number, one, orNull, shape, text, upTo, type Check, type Checks } from '@game/check';
import { BUILD_TICKS, KINDS, LOAN, ORES, SHIELD, TAB, type Ore } from '@game/content';
import { contractsOf, type ContractId } from '@game/contracts';
import { AMONG_BEFORE } from '@game/crisis';
import { HULL_NAMES, HULLS, PART_NAMES } from '@game/hulls';
import { newGame } from '@game/newGame';
import { CAPTAIN_IDS, CONDITION_IDS, PLAIN, STANDARD } from '@game/rules';
import { newBuilding, newColony, type Building, type Colony, type GameState, type Missile, type Price, type Rocket, type Ship, type Shot, type Slices } from '@game/state';
import { SYSTEMS } from '@game/systems';
import { isTale, type Tale } from '@game/tale';
import { castOff, lastTied } from '@game/trade';

export const isSeed = (value: unknown): value is number => isWhole(value, 0, 0xffffffff);
/** A contract that can be played in this version of the game. Each story has its own. */
export const isContract = (value: unknown, tale: Tale | null): value is ContractId => typeof value === 'string' && Object.hasOwn(contractsOf(tale), value) && contractsOf(tale)[value as ContractId].ready;

const perOre = (check: Check): Check => shape<Record<Ore, unknown>>({ greyline: check, ember: check, verdite: check, nightglass: check });
const owner = one('us', 'kryll', 'hollum', 'grund'), side = one('us', 'kryll', 'hollum', 'grund', 'helion'), cell = upTo(CELLS - 1);

const point = { x: number, y: number };
const level: Check = (value) => number(value) && Number(value) > 0;
const price = shape<Price>({ level, history: (value) => list(level)(value) && (value as unknown[]).length > 0 });
const building = shape<Building>({
  id: count, kind: one(...KINDS), cell, built: upTo(BUILD_TICKS), hurt: flag, on: flag, aim: number, cool: count, dug: count, hits: upTo(SHIELD.hits), restUntil: count, gift: one(true, undefined), shut: one(true, undefined),
});
const ship = shape<Ship>({
  ...point, id: count, side, hull: one(...HULL_NAMES), flagship: flag, heading: number, speed: number, hp: number, cool: number, volleys: number,
  mode: one('form', 'attack', 'away', 'leave', 'dying'), target: orNull(count), coast: number,
  parts: list(one(...PART_NAMES)), most: number, shield: number, rest: number, racks: count, spin: number, foe: orNull(count), way: shape(point), charge: count, vent: count, colours: one(undefined, 'us', 'kryll', 'hollum', 'grund', 'helion'),
});
const rocket = shape<Rocket>({ ...point, id: count, side, foe: orNull(count), heading: number, speed: number, age: number });
const missile = shape<Missile>({ ...point, id: count, side, warhead: one(...WARHEADS), target: cell, heading: number, high: number, hp: number, salvo: count, start: shape(point), bend: number, age: number, life: number });
const shot = shape<Shot>({ side, kind: one('turret', 'ship', 'slug'), sky: flag, damage: number, from: shape(point), to: shape(point), target: count, life: number, age: number });
const colony = shape<Colony>({
  rock: count, owner, people: count, stores: perOre(count), buildings: list(building), short: count,
  site: shape<Colony['site']>({ seams: (value) => list(one(null, 'ice', ...ORES))(value) && (value as unknown[]).length === CELLS, craters: list(cell) }),
  tanks: shape<Colony['tanks']>({ air: count, water: count }), alert: flag, crossUntil: count, worn: (value) => isRecord(value) && Object.values(value).every(count), focus: orNull(count), ships: list(ship), shots: list(shot), missiles: list(missile), rockets: list(rocket),
});
const run = shape<Omit<GameState, keyof Slices>>({
  version: one(2), mode: one('contract', 'quick'), contract: text, tale: orNull(isTale), seed: isSeed, rng: isSeed, tick: count, nextId: count, credits: number, captain: one(null, ...CAPTAIN_IDS), condition: one(null, ...CONDITION_IDS),
  rules: shape({ ...Object.fromEntries(Object.entries(STANDARD).map(([key, usual]) => [key, typeof usual === 'boolean' ? flag : number])), haulerEvery: level, seats: count } as Checks<typeof STANDARD>),
  shipped: count, shippedOf: perOre(count), prices: perOre(price), loan: shape<GameState['loan']>({ taken: flag, owed: upTo(LOAN.crates) }), tab: (value) => number(value) && Number(value) >= 0 && Number(value) <= TAB.most, crewUnpaid: flag,
  rocks: (value) => list(colony)(value) && (value as unknown[]).length > 0, result: one(null, 'won', 'lost'),
});

const differ = (values: readonly number[]): boolean => new Set(values).size === values.length;

/** The rocks of one place: each only once, never Anvil itself, and all of them ours. Whoever is still coming belongs to somebody else. */
function liesRight({ joining: { pieces, run: coming }, rocks }: GameState): boolean {
  const ownerOf = (rock: number): Colony['owner'] | undefined => rocks.find((each) => each.rock === rock)?.owner;
  return differ(pieces.map(({ rock }) => rock)) && differ(pieces.map(({ at }) => Math.sign(at.x))) && pieces.every(({ rock }) => rock !== 0 && ownerOf(rock) === 'us') && (coming === null || (ownerOf(coming.rock) ?? 'us') !== 'us');
}

/** A contract that ends at the court has one, on a rock where somebody lives. Only testers have a save from before it was built. */
const hasCourt = ({ contract, tale, storm: { rock }, rocks }: GameState): boolean => (contractsOf(tale)[contract].storm === undefined ? rock === null : rocks.some((colony) => colony.rock === rock));
function isRun(value: unknown): value is GameState {
  if (!run(value) || !isRecord(value) || !SYSTEMS.every(({ slice }) => slice === undefined || slice.whole(value[slice.name]))) return false;
  const state = value as unknown as GameState, ids = [...state.rocks.flatMap((c) => [...c.buildings, ...c.ships, ...c.missiles, ...c.rockets]), ...state.belt.journeys].map((thing) => thing.id), [anvil] = state.rocks;
  return isContract(state.contract, state.tale) && hasCourt(state) && differ(ids) && ids.every((id) => id < state.nextId) && differ(state.rocks.map((c) => c.rock)) && state.rocks.every((c) => differ(c.buildings.map((b) => b.cell)))
    && state.raid.sent <= contractsOf(state.tale)[state.contract].raids.length && anvil.rock === 0 && anvil.owner === 'us' && liesRight(state)
    // Only a colony whose story is over has no command centre, or one that is still in the crash that took it. It can even have won in that crash.
    && (state.result !== null || state.burn.run?.phase === 'crash' || anvil.buildings.some((b) => b.kind === 'command'));
}

/** Fields that a save has not got are those the game did not have yet when it was written. They get their usual value, however deep they lie. */
function fill(saved: unknown, usual: unknown): unknown {
  if (saved === undefined) return structuredClone(usual);
  if (!isRecord(saved) || !isRecord(usual)) return saved;
  return { ...saved, ...Object.fromEntries(Object.keys(usual).map((key) => [key, fill(saved[key], usual[key])])) };
}
const fillEach = (saved: unknown, usual: object): unknown => (Array.isArray(saved) ? saved.map((entry) => fill(entry, usual)) : saved);

// What a field of these is when a save has not got it. What makes each one itself, such as its id, is not here: without that it is no use.
const without = (thing: object, ...keys: readonly string[]): object => Object.fromEntries(Object.entries(thing).filter(([key]) => !keys.includes(key)));
const BUILDING = without(newBuilding(0, 'mine', 0), 'id', 'kind', 'cell');
const SHIP: Partial<Ship> = { hull: 'raider', flagship: false, heading: 0, speed: 84, hp: 1, cool: 0, volleys: 0, mode: 'leave', target: null, coast: 0, parts: [], most: 1, shield: 0, rest: 0, racks: 0, spin: 0, foe: null, way: { x: 0, y: 0 }, charge: 0, vent: 0 };
const SHOT: Partial<Shot> = { kind: 'turret', sky: false, damage: 1, life: 1, age: 0 };
const MISSILE: Partial<Missile> = { warhead: 'blast', heading: 0, high: 0, hp: 1, salvo: 0, start: { x: 0, y: 0 }, bend: 0, age: 0, life: 1 };

/** A ship saved before there was a `most` is measured against a whole one. Those saves had no war yet. */
const withMost = (ship: unknown): unknown => (isRecord(ship) && ship['most'] === undefined && typeof ship['hp'] === 'number' ? { ...ship, most: Math.max(ship['hp'], HULLS[HULL_NAMES.find((hull) => hull === ship['hull']) ?? 'raider'].hp) } : ship);

function fillColony(saved: unknown, fresh: Colony): unknown {
  const whole = fill(saved, without(newColony(0, 'us', fresh.site, 0, 1), 'rock', 'owner', 'buildings'));
  if (!isRecord(whole)) return whole;
  const { buildings, ships, shots, missiles } = whole;
  return { ...whole, buildings: fillEach(buildings, BUILDING), ships: fillEach(Array.isArray(ships) ? ships.map(withMost) : ships, SHIP), shots: fillEach(shots, SHOT), missiles: fillEach(missiles, MISSILE) };
}

/** Reads a contract half played, or null when anything in it is wrong. */
export function readRun(saved: unknown): GameState | null {
  if (!isRecord(saved)) return null;
  const tale = isTale(saved['tale']) ? saved['tale'] as Tale : null;
  if (!isContract(saved['contract'], tale) || !isSeed(saved['seed'])) return null;
  const { rocks: [anvil], ...fresh } = newGame(saved['contract'], saved['seed'], { ...PLAIN, tale }), whole = fill(saved, fresh) as Record<string, unknown>;
  whole['rocks'] = Array.isArray(saved['rocks']) ? saved['rocks'].map((colony) => fillColony(colony, anvil)) : null;
  // Before there were plans anybody could build the twin turret, so whoever was playing has them.
  if (saved['plans'] === undefined && contractsOf(tale)[saved['contract']].buildings.includes('turret')) whole['plans'] = { ...fresh.plans, owned: ['turret'] };
  // One from before the caretakers came keeps the crisis that its seed gave it then.
  if (isRecord(whole['crisis']) && !(isRecord(saved['crisis']) && 'among' in saved['crisis'])) whole['crisis']['among'] = AMONG_BEFORE;
  for (const { slice } of SYSTEMS) {
    const kept = slice === undefined ? null : whole[slice.name];
    if (isRecord(kept)) for (const [name, usual] of Object.entries(slice?.entries ?? {})) kept[name] = fillEach(kept[name], usual);
  }
  if (!isRun(whole)) return null;
  if (isRecord(saved['fleet']) && saved['fleet']['tied'] === undefined) {
    whole.fleet.tied = lastTied(whole);
    // The older game has settled the deals of this visit already. What is `fresh` is not counted as missed when it ends.
    if (castOff(whole)) for (const deal of whole.relations.deals) deal.fresh = true;
  }
  return whole;
}
