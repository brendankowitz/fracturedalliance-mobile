/**
 * The open belt. Each hauler asks for more than the one before, and three that leave short end the game. Something
 * different happens after every one: a demand, a find or a raid, and after every second one a gift.
 *
 * Everything dealt here comes from the seed and the number of the hauler, never from the numbers the rest of the game
 * draws. So two players with one belt code get the same asks, gifts and visitors, however differently they play.
 */
import type { CaptainId } from '../story/captains';
import { FINDS } from '../story/finds';
import { PEOPLE } from '../story/people';
import { count, flag, list, one, orNull, shape, text, type Check } from './check';
import { oreUnder } from './colony';
import { DAY, DRILL, KINDS, ODO, ORES, type Kind, type Ore } from './content';
import { isTruce } from './crisis';
import { isQuick, seen } from './finds';
import { newShip } from './hulls';
import { planRaid, type Raider } from './raid';
import { createRng, mixSeed } from './rng';
import { BLUEPRINT_IDS, PLAIN, rulesFor, type BlueprintId, type ConditionId, type Scenario, type Setup } from './rules';
import { SHAPES, type ShapeId } from './shapes';
import { at, colonyAt, each, finished, type Building, type Colony, type GameState } from './state';
import type { Command, GameEvent, System } from './systems';
import { isTide } from './tide';
import { hauler } from './trade';

export type Gift =
  | { readonly type: 'blueprint'; readonly id: BlueprintId }
  /** The next one of this kind costs nothing. */
  | { readonly type: 'building'; readonly kind: Kind }
  | { readonly type: 'people'; readonly n: number }
  /** Deep drills that cost nothing. */
  | { readonly type: 'drills'; readonly n: number }
  /** A better hull for Late Fee. */
  | { readonly type: 'hull'; readonly hull: 'fighter' | 'bastion' };

export interface QuickState {
  shape: ShapeId;
  /** One of the belts after the new story: see patches.ts and owned.ts. Nothing else in this file happens there. */
  scenario: Scenario | null;
  blueprints: BlueprintId[];
  /** The hauler that is here, or comes next. The first is 1. */
  hauler: number;
  /** Whether the one that is here has what it asked for. */
  full: boolean;
  filled: number;
  missed: number;
  /** What had been shipped of each ore when this hauler came. */
  before: Record<Ore, number>;
  /** Two gifts to choose from, or none. */
  gifts: Gift[];
  /** Buildings given and not yet put up. */
  free: Kind[];
  /** The ids of the mines with a deep drill, and how many more drills have been given and not yet put in. */
  deep: number[];
  freeDrills: number;
  /** Crates Odo still has to sell before the next hauler. */
  stock: number;
  /** The id of the demand that waits for an answer. */
  call: string | null;
  /** How many demands Vex has made, or in a belt after the new story, how many of its calls have been answered. */
  demands: number;
  /** Marlow has said what a full tab means. A belt keeps this itself, because it begins with whatever was heard in a contract. */
  tabHeard: boolean;
}
export type QuickCommand =
  | { readonly type: 'gift'; readonly choice: number }
  /** Puts a deep drill in a mine. */
  | { readonly type: 'drill'; readonly rock: number; readonly cell: number }
  /** The demand has been answered. What the answer costs and brings comes as effects of its own. */
  | { readonly type: 'answered' }
  | { readonly type: 'tabHeard' };
export type QuickEvent =
  | { readonly type: 'haulerFull' | 'haulerShort'; readonly hauler: number }
  | { readonly type: 'giftsOffered' | 'giftTaken' }
  | { readonly type: 'drilled'; readonly rock: number; readonly cell: number }
  /** The hauler has gone after which the asks climb faster. Whatever threatens everyone is on its way now: see crisis.ts. */
  | { readonly type: 'crisisDue' };

/** Which best score a belt counts for, and what it counts. */
export const kindOf = ({ quick }: GameState): string => quick.scenario ?? quick.shape;
/** Where peoples come to trade, a supper is worth more than any number of ships. */
export const scoreOf = ({ quick, patches, owned }: GameState): number => (quick.scenario === null ? quick.filled : quick.scenario === 'owned' ? owned.seen : patches.suppers * SUPPER_SCORE + patches.ships);
export const SUPPER_SCORE = 1000;
export const MISSES = 3;
/** What holding out against a crisis is worth, besides the lamp: how many haulers ask for less, and how much less. */
export const THANKS = { haulers: 2, less: 1 / 3 } as const;
/** Helion's thanks for a full hold, on top of what the crates bring. */
export const FULL_PAY = 180;
const GIFT_PEOPLE = 5, GIFT_DRILLS = 2;
/** After this many haulers the asks climb faster, and the gifts are bigger. The long drift gets there sooner, because its haulers are slower. */
const lateAfter = (lies: ShapeId): number => (lies === 'drift' ? 5 : 7);
const GIFT_KINDS: readonly Kind[] = ['refinery', 'habitat', 'life', 'turret', 'shield'];
/** Those that change something on one rock in the middle of a game. */
const GIFT_BLUEPRINTS: readonly BlueprintId[] = ['hungry', 'veins', 'paper', 'loud', 'wells', 'salvage', 'buried', 'insured'];

/** A few throws of the dice that belong to one hauler and one purpose. */
const throwsFor = (seed: number, hauler: number, purpose: number): ((sides: number) => number) => {
  const rng = createRng(mixSeed(mixSeed(seed, hauler), purpose));
  return (sides) => Math.floor(rng.next() * sides);
};

export interface Ask {
  readonly crates: number;
  /** Some of them have to be of one ore. */
  readonly some: { readonly ore: Ore; readonly crates: number } | null;
}
/** Whether hauler `n` asks for less, because we held the belt for everyone. */
export const isOwed = ({ crisis: { owed } }: GameState, n: number): boolean => owed > 0 && n >= owed && n < owed + THANKS.haulers;
/** What a hauler asks for. The number is the same for everyone, so that scores can be compared, but for those that owe us one. */
export function askOf(state: GameState, n: number): Ask {
  const { seed, quick: { shape: lies } } = state, late = Math.max(0, n - lateAfter(lies)), crates = Math.round(((5 + 2 * n + 0.5 * n * n) * (lies === 'drift' ? 1.2 : 1) + 6 * late * late) * (isOwed(state, n) ? 1 - THANKS.less : 1));
  const roll = throwsFor(seed, n, 1), ore = ORES[roll(ORES.length)] ?? 'greyline', picky = n >= 3 && roll(5) < 2;
  return { crates, some: picky ? { ore, crates: Math.max(1, Math.round(crates * (ore === 'nightglass' ? 0.1 : 0.25))) } : null };
}
export interface Hold { readonly all: number; readonly some: number }
/** What is aboard the hauler that is here. Nothing, when none is. */
export const aboard = (state: GameState): Hold => (hauler(state).docked ? loadedNow(state) : { all: 0, some: 0 });
function loadedNow(state: GameState): Hold {
  const { before, hauler: n } = state.quick, { some } = askOf(state, n), loaded = (ore: Ore): number => state.shippedOf[ore] - before[ore];
  return { all: ORES.reduce((sum, ore) => sum + loaded(ore), 0), some: some === null ? 0 : loaded(some.ore) };
}
export function enough(ask: Ask, hold: Hold): boolean { return hold.all >= ask.crates && hold.some >= (ask.some?.crates ?? 0); }

/** What to load to give the hauler what it still wants, the cheapest crates first. Null when the store has not got it all. */
export function rest(state: GameState, colony: Colony): readonly { readonly ore: Ore; readonly crates: number }[] | null {
  const { crates, some } = askOf(state, state.quick.hauler), hold = aboard(state), named = some === null ? 0 : Math.max(0, some.crates - hold.some);
  if (some !== null && colony.stores[some.ore] < named) return null;
  let left = Math.max(named, crates - hold.all);
  // In the great tide the engines want the ember, so it goes last.
  const loads = (isTide(state) ? [...ORES.filter((ore) => ore !== 'ember'), 'ember' as const] : ORES).map((ore) => ({ ore, crates: ore === some?.ore ? named : 0 }));
  for (const load of loads) left -= load.crates;
  for (const load of loads) { const more = Math.min(left, colony.stores[load.ore] - load.crates); load.crates += more; left -= more; }
  return left > 0 ? null : loads.filter((load) => load.crates > 0);
}

interface Visit { readonly who: Raider; readonly ships: number }
/** Who comes to rob us after hauler `n` has left, in each shape of belt. The other visits are the same in all of them. */
export function raidAfter({ seed, rules, quick: { shape: lies } }: GameState, n: number): Visit | null {
  // Somebody wanted by Vex is wanted by everyone.
  const size = (rules.trustKryll === 0 ? 2 : 1) + Math.floor(n / 2), third = n % 3 === 0, who = (['kryll', 'hollum', 'grund'] as const)[throwsFor(seed, n, 2)(3)] ?? 'kryll';
  switch (lies) {
    case 'ring': return third ? { who, ships: size } : n % 3 === 2 && n > 3 ? { who: 'hollum', ships: Math.ceil(size / 2) } : null;
    case 'clusters': return n >= 6 && n % 3 !== 1 ? { who, ships: size + 1 } : null;
    case 'core': return third ? { who, ships: size + 1 } : null;
    case 'wrecks': return n % 3 !== 1 ? { who, ships: Math.ceil(size * 0.5) } : null;
    case 'drift': case 'orbit': return third ? { who, ships: size } : null;
  }
}

const STARTS = FINDS.filter(({ quick, startable, choices }) => quick && startable && choices.filter((choice) => isQuick(choice)).length > 1);

/** What a deep drill costs now. Each one makes the next dearer. */
export const drillCost = ({ quick, rocks }: GameState): number =>
  (quick.freeDrills > 0 ? 0 : DRILL.cost + DRILL.more * rocks.reduce((sum, colony) => sum + colony.buildings.filter(({ id }) => quick.deep.includes(id)).length, 0));
/** Only in the open belt, once for each mine, and while there is still ore under it. */
export const canDeepen = ({ mode, quick }: GameState, colony: Colony, mine: Building): boolean =>
  mode === 'quick' && mine.kind === 'mine' && finished(mine) && !mine.hurt && oreUnder(colony, mine.cell) !== null && !quick.deep.includes(mine.id);

/** Two gifts, and never two of a sort. */
function giftsAfter({ seed, quick, fleet: { flagship } }: GameState, n: number): Gift[] {
  const roll = throwsFor(seed, n, 3), left = GIFT_BLUEPRINTS.filter((id) => !quick.blueprints.includes(id)), id = left[roll(left.length)];
  const hull = flagship.hull === 'scout' ? 'fighter' : flagship.hull === 'fighter' && n > 6 ? 'bastion' : null;
  const late = n > lateAfter(quick.shape), building: Gift = { type: 'building', kind: GIFT_KINDS[roll(GIFT_KINDS.length)] ?? 'refinery' };
  const things: Gift[] = [
    late ? { type: 'drills', n: GIFT_DRILLS } : building, { type: 'people', n: GIFT_PEOPLE * (late ? 2 : 1) },
    ...(hull === null ? [] : [{ type: 'hull', hull } as const]),
  ];
  const [thing] = things.splice(roll(things.length), 1), other: Gift | undefined = id === undefined ? things[0] : { type: 'blueprint', id };
  return [other, thing].filter((gift) => gift !== undefined);
}

/** A belt after the new story. It has no captain, no code and no sky of its own. */
export const scenarioSetup = (scenario: Scenario): Setup => ({ ...PLAIN, shape: 'ring', scenario });

/** Everything a belt code decides. The same number always gives the same belt. */
export function setupOf(seed: number): Setup & { readonly captain: CaptainId; readonly shape: ShapeId } {
  const roll = throwsFor(seed, 0, 4), pick = <T>(of: readonly T[], or: T): T => of[roll(of.length)] ?? or;
  return {
    ...PLAIN,
    // Two captains stay at home: there is nothing to scan here, and only Late Fee to race.
    captain: pick<CaptainId>(['union', 'smuggler', 'botanist', 'debtor'], 'union'),
    shape: pick(SHAPES, 'ring'),
    condition: pick<ConditionId | null>([null, null, 'dust', 'frost', 'rush', 'festival'], null),
  };
}
const setupNow = (state: GameState): Setup => ({ ...PLAIN, captain: state.captain, condition: state.condition, shape: state.quick.shape, blueprints: state.quick.blueprints });

function take(state: GameState, gift: Gift): void {
  const { quick, rocks: [anvil], fleet } = state;
  switch (gift.type) {
    case 'blueprint':
      quick.blueprints.push(gift.id);
      state.rules = rulesFor(setupNow(state));
      break;
    case 'building': quick.free.push(gift.kind); break;
    case 'people': anvil.people += gift.n; break;
    case 'drills': quick.freeDrills += gift.n; break;
    case 'hull':
      fleet.flagship = { ...fleet.flagship, hull: gift.hull };
      // Late Fee may be in the air. The new hull takes over on the spot.
      anvil.ships = anvil.ships.map((ship) => (ship.flagship ? { ...newShip(state, 'us', gift.hull, ship), flagship: true, mode: ship.mode, target: ship.target, coast: ship.coast } : ship));
      break;
  }
}

function apply(state: GameState, command: Command, events: GameEvent[]): boolean {
  const { quick } = state;
  if (command.type === 'gift') {
    const gift = quick.gifts[command.choice];
    if (gift === undefined) return true;
    quick.gifts = [];
    take(state, gift);
    events.push({ type: 'giftTaken' });
    return true;
  }
  if (command.type === 'drill') {
    const colony = colonyAt(state, command.rock), mine = colony === undefined ? undefined : at(colony, command.cell), cost = drillCost(state);
    if (colony === undefined || mine === undefined || !canDeepen(state, colony, mine) || state.credits < cost) return true;
    state.credits -= cost;
    quick.freeDrills = Math.max(0, quick.freeDrills - 1);
    quick.deep.push(mine.id);
    events.push({ type: 'drilled', rock: command.rock, cell: command.cell });
    return true;
  }
  if (command.type === 'tabHeard') { quick.tabHeard = true; return true; }
  if (command.type !== 'answered') return false;
  if (quick.scenario !== null) quick.demands += 1;
  quick.call = null;
  return true;
}

/** How long after a hauler has left the rest of the belt turns up. A find never comes in the same moment as Vex. */
const CALL_AFTER = 1.5 * DAY, RAID_AFTER = 3.5 * DAY, FIND_AFTER_VEX = 2.5 * DAY;

/** The visit after a hauler has gone: Vex, a find or both, so that with the gifts there is something to decide every time. */
function visit(state: GameState, gone: number): void {
  const { quick, finds } = state, truce = isTruce(state), theirs = gone % 3 === 1, vex = theirs && !truce;
  if (vex) {
    const { demands } = PEOPLE.kryll;
    quick.call = demands[Math.min(quick.demands, demands.length - 1)]?.id ?? null;
    quick.demands += 1;
  }
  // Nobody may be able to pay Vex. When there is no gift either, something is found as well.
  if (gone % 3 === 2 || (theirs && truce) || (gone % 2 === 1 && gone > 1)) {
    const fresh = STARTS.filter(({ id, choices }) => !seen(state, id) && !(truce && choices.some(({ effects }) => effects.some((effect) => 'raid' in effect)))), find = fresh[throwsFor(state.seed, gone, 5)(fresh.length)];
    if (find !== undefined) finds.coming.push({ id: find.id, rock: 0, due: state.tick + (vex ? FIND_AFTER_VEX : 0) });
  }
}

/** A hauler counts the moment it is full, also when it is loaded while the clock is stopped. */
export function countFull(state: GameState, events: GameEvent[], aboard = hauler(state).docked): void {
  const { quick } = state;
  if (state.mode !== 'quick' || quick.scenario !== null || !aboard || quick.full || !enough(askOf(state, quick.hauler), loadedNow(state))) return;
  quick.full = true;
  quick.filled += 1;
  state.credits += FULL_PAY;
  events.push({ type: 'haulerFull', hauler: quick.hauler });
}

function step(state: GameState, events: GameEvent[]): void {
  if (state.mode !== 'quick' || state.quick.scenario !== null) return;
  const { quick } = state, clock = hauler(state);
  if (events.some(({ type }) => type === 'docked')) { quick.before = { ...state.shippedOf }; quick.full = false; }
  // What was loaded in the last moment before it leaves is aboard too.
  const leaves = events.some(({ type }) => type === 'undocked');
  countFull(state, events, clock.docked || leaves);
  if (leaves) {
    const gone = quick.hauler;
    quick.stock = ODO.stock;
    quick.hauler += 1;
    const short = !quick.full;
    quick.full = false;
    if (short) {
      quick.missed += 1;
      events.push({ type: 'haulerShort', hauler: gone });
      if (quick.missed >= MISSES) { state.result = 'lost'; events.push({ type: 'lost' }); return; }
    }
    const crisis = gone === lateAfter(quick.shape), raid = crisis || isTruce(state) ? null : raidAfter(state, gone);
    if (raid !== null) planRaid(state, { ...raid, rock: 0, volleys: 2 + Math.floor(gone / 5), due: state.tick + RAID_AFTER }, events);
    if (gone % 2 === 0) { quick.gifts = giftsAfter(state, gone); events.push({ type: 'giftsOffered' }); }
    if (crisis) events.push({ type: 'crisisDue' });
  }
  if (quick.hauler > 1 && clock.sinceLeft === CALL_AFTER) visit(state, quick.hauler - 1);
}

const gift: Check = (value) => [
  shape<Gift & { type: 'blueprint' }>({ type: one('blueprint'), id: one(...BLUEPRINT_IDS) }), shape<Gift & { type: 'building' }>({ type: one('building'), kind: one(...KINDS) }),
  shape<Gift & { type: 'people' }>({ type: one('people'), n: count }), shape<Gift & { type: 'drills' }>({ type: one('drills'), n: count }), shape<Gift & { type: 'hull' }>({ type: one('hull'), hull: one('fighter', 'bastion') }),
].some((check) => check(value));

export const quick: System = {
  slice: {
    name: 'quick',
    whole: shape<QuickState>({
      shape: one(...SHAPES), scenario: one(null, 'patches', 'owned'), blueprints: list(one(...BLUEPRINT_IDS)), hauler: count, full: flag, filled: count, missed: count,
      before: shape<Record<Ore, number>>({ greyline: count, ember: count, verdite: count, nightglass: count }), gifts: list(gift), free: list(one(...KINDS)),
      deep: list(count), freeDrills: count, stock: count,
      call: orNull(text), demands: count, tabHeard: flag,
    }),
  },
  start(state) {
    state.quick = { shape: 'ring', scenario: null, blueprints: [], hauler: 1, full: false, filled: 0, missed: 0, before: each(() => 0), gifts: [], free: [], deep: [], freeDrills: 0, stock: ODO.stock, call: null, demands: 0, tabHeard: false };
  },
  apply,
  step,
};
