/**
 * The open belt. Each hauler asks for more than the one before, and three that leave short end the game. Something
 * different happens after every one: a demand, a find or a raid, and after every second one a gift.
 *
 * Everything dealt here comes from the seed and the number of the hauler, never from the numbers the rest of the game
 * draws. So two players with one belt code get the same asks, gifts and visitors, however differently they play.
 */
import type { CaptainId } from '../story/captains';
import { FINDS, type Choice } from '../story/finds';
import { PEOPLE } from '../story/people';
import type { Effect } from '../story/types';
import { count, flag, list, one, orNull, shape, text, type Check } from './check';
import { DAY, DRILL, KINDS, ODO, ORES, type Kind, type Ore } from './content';
import { planRaid, type Raider } from './raid';
import { createRng, mixSeed } from './rng';
import { BLUEPRINT_IDS, PLAIN, rulesFor, SHAPE_IDS, type BlueprintId, type ConditionId, type Setup, type ShapeId } from './rules';
import { at, colonyAt, each, finished, type Building, type Colony, type GameState } from './state';
import type { Command, GameEvent, System } from './systems';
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
  /** The id of the demand or the find that waits for an answer. */
  call: string | null;
  /** How many demands Vex has made. */
  demands: number;
  /** The next step of a find, and the tick it turns up. */
  later: { find: string; due: number } | null;
}
export type QuickCommand =
  | { readonly type: 'gift'; readonly choice: number }
  /** Puts a deep drill in a mine. */
  | { readonly type: 'drill'; readonly rock: number; readonly cell: number }
  /** The demand or find has been answered. What the answer costs and brings comes as effects of its own. */
  | { readonly type: 'answered'; readonly next?: { readonly find: string; readonly days: number } };
export type QuickEvent =
  | { readonly type: 'haulerFull' | 'haulerShort'; readonly hauler: number }
  | { readonly type: 'giftsOffered' | 'giftTaken' }
  | { readonly type: 'drilled'; readonly rock: number; readonly cell: number }
  /** The tenth hauler has gone. Whatever threatens everyone may come now: see crisis.ts. */
  | { readonly type: 'crisisDue' };

export const MISSES = 3;
/** Helion's thanks for a full hold, on top of what the crates bring. */
export const FULL_PAY = 180;
const CRISIS_AFTER = 10;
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
/** What a hauler asks for. The number is the same for everyone, so that scores can be compared. */
export function askOf({ seed, quick: { shape: lies } }: GameState, n: number): Ask {
  const late = Math.max(0, n - lateAfter(lies)), crates = Math.round((5 + 2 * n + 0.5 * n * n) * (lies === 'drift' ? 1.2 : 1) + 6 * late * late);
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
  const loads = ORES.map((ore) => ({ ore, crates: ore === some?.ore ? named : 0 }));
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
    case 'wreck': return n % 3 !== 1 ? { who, ships: Math.ceil(size * 0.5) } : null;
    case 'drift': case 'orbit': return third ? { who, ships: size } : null;
  }
}

/** What a choice can do in the open belt, where there is no map and nobody keeps count of trust. */
const works = (effect: Effect): boolean => ['credits', 'crates', 'people', 'tank', 'hurt', 'raid'].some((name) => name in effect);
const good = ({ effects }: Choice): boolean => effects.every(works);
const FOUND = FINDS.filter(({ quick }) => quick).map((find) => ({
  ...find, choices: find.choices.filter((choice) => good(choice) && (choice.next === undefined || FINDS.some(({ id, choices }) => id === choice.next?.find && choices.some(good)))),
}));
/** A find as it is in the open belt, with only the choices that mean something there. */
export const findHere = (id: string): (typeof FOUND)[number] | undefined => FOUND.find((find) => find.id === id);
const STARTS = FOUND.filter(({ startable, choices }) => startable && choices.length > 1);

/** What a deep drill costs now. Each one makes the next dearer. */
export const drillCost = ({ quick, rocks }: GameState): number =>
  (quick.freeDrills > 0 ? 0 : DRILL.cost + DRILL.more * rocks.reduce((sum, colony) => sum + colony.buildings.filter(({ id }) => quick.deep.includes(id)).length, 0));
/** Only in the open belt, and once for each mine. */
export const canDeepen = ({ mode, quick }: GameState, mine: Building): boolean => mode === 'quick' && mine.kind === 'mine' && finished(mine) && !mine.hurt && !quick.deep.includes(mine.id);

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

/** Everything a belt code decides. The same number always gives the same belt. */
export function setupOf(seed: number): Setup & { readonly captain: CaptainId; readonly shape: ShapeId } {
  const roll = throwsFor(seed, 0, 4), pick = <T>(of: readonly T[], or: T): T => of[roll(of.length)] ?? or;
  return {
    ...PLAIN,
    // Two captains stay at home: there is nothing to scan here, and only Late Fee to race.
    captain: pick<CaptainId>(['union', 'smuggler', 'botanist', 'debtor'], 'union'),
    shape: pick(SHAPE_IDS, 'ring'),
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
    case 'hull': fleet.flagship = { ...fleet.flagship, hull: gift.hull }; break;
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
    if (mine === undefined || !canDeepen(state, mine) || state.credits < cost) return true;
    state.credits -= cost;
    quick.freeDrills = Math.max(0, quick.freeDrills - 1);
    quick.deep.push(mine.id);
    events.push({ type: 'drilled', rock: command.rock, cell: command.cell });
    return true;
  }
  if (command.type !== 'answered') return false;
  quick.call = null;
  if (command.next !== undefined) quick.later = { find: command.next.find, due: state.tick + command.next.days * DAY };
  return true;
}

/** How long after a hauler has left the rest of the belt turns up. */
const CALL_AFTER = 1.5 * DAY, RAID_AFTER = 3.5 * DAY;

function openFind(state: GameState, id: string): void {
  state.quick.call = id;
  if (!state.finds.seen.includes(id)) state.finds.seen.push(id);
}

/** The visit after a hauler has gone. Every third brings a raid instead, but there is always something to decide: a gift, or a find. */
function visit(state: GameState, gone: number): void {
  const { quick, finds } = state;
  if (gone % 3 === 1) {
    const { demands } = PEOPLE.kryll;
    quick.call = demands[Math.min(quick.demands, demands.length - 1)]?.id ?? null;
    quick.demands += 1;
  } else if (gone % 3 === 2 || gone % 2 === 1) {
    const fresh = STARTS.filter(({ id }) => !finds.seen.includes(id)), find = fresh[throwsFor(state.seed, gone, 5)(fresh.length)];
    if (find !== undefined) openFind(state, find.id);
  }
}

function step(state: GameState, events: GameEvent[]): void {
  if (state.mode !== 'quick') return;
  const { quick } = state, clock = hauler(state);
  if (events.some(({ type }) => type === 'docked')) { quick.before = { ...state.shippedOf }; quick.full = false; }
  // What was loaded in the last moment before it leaves is aboard too.
  const leaves = events.some(({ type }) => type === 'undocked');
  if ((clock.docked || leaves) && !quick.full && enough(askOf(state, quick.hauler), loadedNow(state))) {
    quick.full = true;
    quick.filled += 1;
    state.credits += FULL_PAY;
    events.push({ type: 'haulerFull', hauler: quick.hauler });
  }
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
    const raid = raidAfter(state, gone);
    if (raid !== null) planRaid(state, { ...raid, rock: 0, volleys: 2 + Math.floor(gone / 5), due: state.tick + RAID_AFTER }, events);
    if (gone % 2 === 0) { quick.gifts = giftsAfter(state, gone); events.push({ type: 'giftsOffered' }); }
    if (gone === CRISIS_AFTER) events.push({ type: 'crisisDue' });
  }
  if (quick.hauler > 1 && clock.sinceLeft === CALL_AFTER) visit(state, quick.hauler - 1);
  if (quick.later !== null && quick.later.due <= state.tick && quick.call === null) { openFind(state, quick.later.find); quick.later = null; }
}

const gift: Check = (value) => [
  shape<Gift & { type: 'blueprint' }>({ type: one('blueprint'), id: one(...BLUEPRINT_IDS) }), shape<Gift & { type: 'building' }>({ type: one('building'), kind: one(...KINDS) }),
  shape<Gift & { type: 'people' }>({ type: one('people'), n: count }), shape<Gift & { type: 'drills' }>({ type: one('drills'), n: count }), shape<Gift & { type: 'hull' }>({ type: one('hull'), hull: one('fighter', 'bastion') }),
].some((check) => check(value));

export const quick: System = {
  slice: {
    name: 'quick',
    whole: shape<QuickState>({
      shape: one(...SHAPE_IDS), blueprints: list(one(...BLUEPRINT_IDS)), hauler: count, full: flag, filled: count, missed: count,
      before: shape<Record<Ore, number>>({ greyline: count, ember: count, verdite: count, nightglass: count }), gifts: list(gift), free: list(one(...KINDS)),
      deep: list(count), freeDrills: count, stock: count,
      call: orNull(text), demands: count, later: orNull(shape<NonNullable<QuickState['later']>>({ find: text, due: count })),
    }),
  },
  start(state) {
    state.quick = { shape: 'ring', blueprints: [], hauler: 1, full: false, filled: 0, missed: 0, before: each(() => 0), gifts: [], free: [], deep: [], freeDrills: 0, stock: ODO.stock, call: null, demands: 0, later: null };
  },
  apply,
  step,
};
