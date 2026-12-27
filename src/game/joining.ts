/**
 * Two rocks that have become one place: how they are brought together, and what it gives us. Goods go across by cart, and
 * people for nothing. Each rock makes its own power, air and water. A raid on one is met by the turrets of both.
 */
import { advance, homeward, newApproach, offsetOf, SIDE, wholeApproach, type Approach } from './approach';
import { addColony, beltRock, daysTo } from './belt';
import { CELLS, column, COMMAND_CELL, row, touches, type Point, type Site } from './board';
import { count, flag, list, number, one, orNull, shape, text, upTo, type Check } from './check';
import { costOf, fits, roomIn, share, stored, storeSize, supply } from './colony';
import { BUILD_TICKS, COMMAND, DAY, KINDS, ORE, ORES, type Kind, type Ore } from './content';
import { burnsADay, enginesOn, skyOver } from './move';
import { behindEdge, isPart, keptBy, sideOf, type Cart, type Piece } from './pieces';
import { RUN_UP } from './ram';
import { ANNOUNCED_DAYS, changeTrust, comeFor, isBroken, MOST_TRUST, raidsBy, ring, RIVALS, silence, whatIf } from './relations';
import { newRival } from './rival';
import type { Party } from './sides';
import { colonyAt, contractOf, newBuilding, newColony, underAttack, type Building, type Colony, type GameState, type Rival } from './state';
import type { GameEvent, System } from './systems';
import type { Tale } from './tale';
import { hauler } from './trade';

/** What a contract says of somebody who is to be won over. */
export interface JoinPlan {
  readonly who: Party;
  /** The trust, and the raids held off, from which on they can be asked. */
  readonly trust: number;
  readonly held: number;
  /** How many working engines it takes to push them. */
  readonly engines: number;
  /** Who does not want it to happen, and comes for us. Nothing we have can break them. */
  readonly against: Timetable;
}
/** Somebody who comes for us again and again: from which day, how many days apart, and with how many ships. */
export interface Timetable { readonly who: Party; readonly first: number; readonly every: number; readonly ships: readonly number[] }

interface Kept { readonly kind: Kind; readonly cell: number; readonly hurt: boolean }
/** What a joined rock is, from one contract to the next: the rock itself, and all that stands on it. */
export interface Joined {
  readonly who: Party;
  readonly how: 'asked' | 'pushed';
  /** Not there for one that nobody has seen join, as at an address to try things from. It is a usual one then. */
  readonly rock?: { readonly name: string; readonly at: Point; readonly site: Site; readonly people: number; readonly buildings: readonly Kept[] };
}
const cell = upTo(CELLS - 1), differ = (cells: readonly number[]): boolean => new Set(cells).size === cells.length;
const isSite: Check = shape<Site>({ seams: (value) => list(one(null, 'ice', ...ORES))(value) && (value as unknown[]).length === CELLS, craters: list(cell) });
const isKeptWell: Check = list(shape<Kept>({ kind: one(...KINDS), cell, hurt: flag }));
/** One building to a cell, and the command centre in the middle. */
const areKept: Check = (value) => isKeptWell(value) && differ((value as Kept[]).map((b) => b.cell)) && (value as Kept[]).some((b) => b.kind === 'command' && b.cell === COMMAND_CELL);
export const isJoined: Check = shape<Joined>({
  who: one('hollum', 'grund'), how: one('asked', 'pushed'),
  rock: (value) => value === undefined || shape<NonNullable<Joined['rock']>>({ name: text, at: shape<Point>({ x: number, y: number }), site: isSite, people: count, buildings: areKept })(value),
});

/** What is good in a saved list of them. Nobody has any in the old story, and in the new one the Elder's rock is there once it has been decided how it came, however damaged the rest is. One by itself is from before there could be two. */
export function mendJoined(saved: unknown, tale: Tale | null): readonly Joined[] | null {
  if (tale === null) return null;
  const read = (Array.isArray(saved) ? saved : [saved]).filter((each) => isJoined(each)) as Joined[], whole = read.filter(({ who }, n) => read.findIndex((other) => other.who === who) === n);
  const all = tale.elder === null || whole.some(({ who }) => who === 'grund') ? whole : [{ who: 'grund', how: tale.elder } as const, ...whole];
  return all.length === 0 ? null : all;
}

/** The way together that is being flown, and the ids of what has not stood through it so far. */
export interface Coming extends Approach { readonly rock: number; readonly who: Party; lost: { ours: readonly number[]; theirs: readonly number[] } }
export interface JoiningState {
  /** Nothing else on the belt moves until it is over. */
  run: Coming | null;
  pieces: Piece[];
  /** Raids that a contract counts as held off, and how many buildings of ours the one that is on has cost so far. */
  held: number;
  /** Only there while somebody is overhead and something has fallen. */
  fell?: number;
}

export type JoiningCommand =
  | { readonly type: 'join'; readonly rock: number; readonly how: 'asked' | 'pushed' }
  /** From -1 to 1 across the way. */
  | { readonly type: 'line'; readonly across: number }
  /** The one big button. It holds the engines back on the way, and pushes once they touch. */
  | { readonly type: 'lean'; readonly on: boolean }
  /** Has seen what became of it. */
  | { readonly type: 'landed' };
export type JoiningEvent =
  | { readonly type: 'joinBegan' | 'joined'; readonly rock: number }
  /** A raid is over, and it is one of those that count. */
  | { readonly type: 'raidHeld'; readonly held: number }
  /** A raid is over that does not count, because it cost us so many buildings. */
  | { readonly type: 'raidMissed'; readonly fell: number }
  /** A cart has come over with so many crates. */
  | { readonly type: 'carted'; readonly rock: number; readonly ore: Ore; readonly crates: number };
export const joins = ({ type }: { readonly type: string }): boolean => type === 'line' || type === 'lean' || type === 'landed';

/** Ticks between two carts, and crates in each at the most. */
export const EVERY = DAY / 2, LOAD = 4;
/** Ticks that a cart needs. It is as fast over plates as over a bridge, and has less far to go, so two never come close. */
export const CROSSING = { asked: 135, pushed: 81 } as const;
/** How far from Anvil a joined rock is on the map, to the side and up. */
const NEXT_TO = 5;

/** The most buildings that may fall in a raid that still counts as held off. Damage does not matter. */
export const MAY_FALL = 1;

const engine = (n: number): string => `${n} ${n === 1 ? 'engine' : 'engines'}`;
/** Why nothing of ours is fired at a rock, or flown into it, where somebody is to be won over. Null when it may be. */
export function barred(state: GameState, rock: number): string | null {
  const { joins: plan, harbour } = contractOf(state), owner = colonyAt(state, rock)?.owner;
  if (harbour !== undefined && owner === harbour.against.who) return 'There are people in there, and they believe him';
  return plan === undefined ? null : owner === plan.who ? 'We want them beside us, not in pieces' : owner === plan.against.who ? 'Far too strong for us. We can only hold them off' : null;
}

/** Whether they would hear us, whatever is in the sky just now. */
export function wouldCome(state: GameState): boolean {
  const { joins } = contractOf(state);
  return joins !== undefined && !isPart(state, joins.who) && state.relations.trust[joins.who] >= joins.trust && state.joining.held >= joins.held;
}
/** What it still takes before they can be asked, or pushed, in words for the player. Null when it can begin. */
export function joinLacks(state: GameState, rock: number, how: 'asked' | 'pushed'): string | null {
  const plan = contractOf(state).joins, there = colonyAt(state, rock), [anvil] = state.rocks, need = burnsADay(state);
  if (plan === undefined || there?.owner !== plan.who || isPart(state, plan.who)) return 'Nobody to join us there';
  if (how === 'asked') {
    if (state.relations.trust[plan.who] < plan.trust) return `Trust is ${state.relations.trust[plan.who]} of ${plan.trust}`;
    if (state.joining.held < plan.held) return `Raids held off: ${state.joining.held} of ${plan.held}`;
  } else {
    if (enginesOn(state) < plan.engines) return `Needs ${engine(plan.engines)} running, and ${enginesOn(state)} ${enginesOn(state) === 1 ? 'is' : 'are'}`;
    if (daysTo(state, 0, rock, 1) > RUN_UP) return 'Too far away to push. Move the rock beside them first';
    if (anvil.stores.ember < need) return `Needs ${need} ember`;
  }
  // What flies over either would hang in the air for the whole way.
  return state.burn.flight !== null ? 'We are under way' : skyOver(anvil) ?? (there.ships.length + there.missiles.length > 0 ? 'Not while there is fighting over them' : hauler(state).docked ? 'Not while the hauler is tied up here' : null);
}

/** What it does to everybody's trust. */
function thank(state: GameState, who: Party, how: 'asked' | 'pushed', events: GameEvent[]): void {
  if (how === 'asked') { changeTrust(state, who, 2, events); return; }
  for (const each of RIVALS) changeTrust(state, each, each === who ? -MOST_TRUST : -1, events);
}
/** The same, worked out on a copy by the rules themselves, so that the card can promise it. */
export function joinCosts(state: GameState, who: Party, how: 'asked' | 'pushed'): Readonly<Record<Rival, number>> {
  const then = whatIf(state), { trust: now } = state.relations;
  thank(then, who, how, []);
  const { trust } = then.relations;
  return { kryll: trust.kryll - now.kryll, hollum: trust.hollum - now.hollum, grund: trust.grund - now.grund };
}

/** Begins the last minute before they touch. The player's own way into it is the command, which asks first whether it can. */
export function beginJoin(state: GameState, rock: number, who: Party, how: 'asked' | 'pushed', events: GameEvent[]): void {
  if (state.joining.run !== null || colonyAt(state, rock) === undefined) return;
  state.joining.run = { ...newApproach(how), rock, who, lost: { ours: [], theirs: [] } };
  events.push({ type: 'joinBegan', rock });
}

/** Where it comes to lie, on its own side of us. */
function liesAt(run: Coming): Point { const { x, y } = offsetOf(run); return { x: x * sideOf(run.who), y }; }
/** The buildings nearest to where they meet, so many of them. Never the command centre. */
const nearest = (colony: Colony, n: number, at: Point, theirs: boolean): readonly number[] => {
  const far = ({ cell: on }: Building): number => behindEdge(at, on, theirs);
  return colony.buildings.filter(({ kind }) => kind !== 'command').sort((a, b) => far(a) - far(b)).slice(0, n).map(({ id }) => id);
};
function fly(state: GameState, run: Coming, events: GameEvent[]): void {
  const there = colonyAt(state, run.rock);
  if (there === undefined) { state.joining.run = null; return; }
  advance(run);
  const { landed, lost } = run;
  if (landed !== null && (landed.ours > lost.ours.length || landed.theirs > lost.theirs.length)) run.lost = { ours: nearest(state.rocks[0], landed.ours, liesAt(run), false), theirs: nearest(there, landed.theirs, liesAt(run), true) };
  if (homeward(run) >= 1) settleIn(state, run, there, events);
}

/** Moves what stands where the way comes down to the next good place, or pays for it where there is none. */
function clear(state: GameState, colony: Colony, cells: readonly number[]): void {
  for (const at of cells) {
    const b = colony.buildings.find((other) => other.cell === at);
    if (b === undefined) continue;
    colony.buildings = colony.buildings.filter((other) => other !== b);
    const far = (to: number): number => (touches(to, at) ? 0 : 1) + Math.abs(column(to) - column(at)) + Math.abs(row(to) - row(at));
    const [to] = Array.from({ length: CELLS }, (_, n) => n).filter((n) => !cells.includes(n) && fits(state, colony, b.kind, n)).sort((x, y) => far(x) - far(y));
    if (to !== undefined) colony.buildings.push({ ...b, cell: to });
    else if (b.gift !== true) state.credits += costOf(state, b.kind);
  }
}

/** The way together is over. */
function settleIn(state: GameState, run: Coming, there: Colony, events: GameEvent[]): void {
  state.joining.run = null;
  belong(state, there, { who: run.who, how: run.mood, at: liesAt(run), lost: run.lost }, events);
}
/** From here on it is one place. */
export function belong(state: GameState, there: Colony, { who, how, at, lost }: Pick<Piece, 'who' | 'how' | 'at'> & Pick<Coming, 'lost'>, events: GameEvent[]): void {
  const { rock } = there, [anvil] = state.rocks, spot = beltRock(state, rock), { ours, theirs } = keptBy(at);
  anvil.buildings = anvil.buildings.filter(({ id }) => !lost.ours.includes(id));
  there.buildings = there.buildings.filter(({ id }) => !lost.theirs.includes(id));
  // Nobody is left to send what they had planned, and whatever is on its way turns round.
  silence(state, who, events);
  state.relations.said[who] = null;
  state.raid.coming = state.raid.coming.filter((raid) => raid.who !== who);
  state.belt.journeys = state.belt.journeys.filter(({ kind, side, to }) => !(kind === 'raid' && side === who) && !(to === rock && side === 'us' && kind === 'agent'));
  thank(state, who, how, events);
  Object.assign(there, { owner: 'us', ships: [], shots: [], missiles: [], rockets: [], focus: null });
  if (spot !== undefined) Object.assign(spot, { owner: 'us', seen: true });
  clear(state, anvil, ours);
  clear(state, there, theirs);
  // Their people stay with their lamps on, or have gone in their boats.
  there.people = how === 'pushed' ? 0 : Math.max(there.people, roomIn(supply(state, there, true)));
  state.joining.pieces.push({ rock, who, how, at, carts: [] });
  if (state.tale !== null && who === 'grund') state.tale = { ...state.tale, elder: how };
  lieTogether(state);
  for (const colony of [anvil, there]) share(state, colony);
  events.push({ type: 'joined', rock });
}

/** On the map they go wherever Anvil goes. */
function lieTogether(state: GameState): void {
  const [anvil] = state.belt.map;
  if (anvil === undefined) return;
  for (const { rock, at } of state.joining.pieces) { const spot = beltRock(state, rock); if (spot !== undefined) Object.assign(spot, { x: anvil.x + (at.x < 0 ? -NEXT_TO : NEXT_TO), y: anvil.y - NEXT_TO }); }
}

/** Whatever is dug over there comes across, what sells for most first, for as long as Anvil has room for it. */
function cart(state: GameState, piece: Piece, events: GameEvent[]): void {
  const [anvil] = state.rocks, there = colonyAt(state, piece.rock), here = piece.carts.filter(({ left }) => state.tick - left >= CROSSING[piece.how]);
  if (here.length > 0) piece.carts = piece.carts.filter((one_) => !here.includes(one_));
  for (const { ore, crates } of here) {
    // The store may have become smaller in the meantime. What finds no room goes back.
    const fit = Math.min(crates, Math.max(0, storeSize(anvil) - stored(anvil)));
    anvil.stores[ore] += fit;
    if (there !== undefined) there.stores[ore] += crates - fit;
    if (fit > 0) events.push({ type: 'carted', rock: piece.rock, ore, crates: fit });
  }
  if (there === undefined || state.tick % EVERY !== 0) return;
  const under = state.joining.pieces.reduce((sum, { carts }) => sum + carts.reduce((all, { crates }) => all + crates, 0), 0), room = storeSize(anvil) - stored(anvil) - under;
  const ore = [...ORES].sort((a, b) => ORE[b].price - ORE[a].price).find((each) => there.stores[each] > 0);
  if (ore === undefined || room <= 0) return;
  const crates = Math.min(LOAD, room, there.stores[ore]);
  there.stores[ore] -= crates;
  piece.carts = [...piece.carts, { ore, crates, left: state.tick }];
}

/** Whoever does not want it to happen comes again and again. A raid counts as held off when it is over and hardly anything of ours fell in it, whoever sent it. */
function holdOff(state: GameState, events: GameEvent[]): void {
  const plan = contractOf(state).joins, { joining } = state;
  if (plan === undefined || isPart(state, plan.who)) return;
  for (const event of events) {
    if (!('rock' in event) || event.rock !== 0) continue;
    const { fell = 0 } = joining;
    if (event.type === 'destroyed') joining.fell = fell + 1;
    if (event.type === 'raidOver' && fell > MAY_FALL) events.push({ type: 'raidMissed', fell });
    else if (event.type === 'raidOver') { joining.held += 1; events.push({ type: 'raidHeld', held: joining.held }); }
  }
  // A second raid that arrives during the first belongs to it. What falls while nobody is overhead belongs to none.
  if (!underAttack(state.rocks[0])) delete joining.fell;
  keepComing(state, plan.against, events);
}
/** Sends the next raid of somebody with a timetable once it is time to announce it. */
export function keepComing(state: GameState, { who, first, every, ships }: Timetable, events: GameEvent[]): void {
  const { sent, last } = state.relations.raids[who];
  if (state.tick % DAY !== 0 || isBroken(state, who) || raidsBy(state, who).length > 0) return;
  if (state.tick < (last === null ? (first - 1) * DAY : last + every * DAY) - ANNOUNCED_DAYS * DAY) return;
  ring(state, who, 'attack', events);
  comeFor(state, who, ships[Math.min(sent, ships.length - 1)] ?? 2, events);
}

/** Where one lies that nobody has seen join. */
const USUALLY = { asked: { x: 246, y: -154 }, pushed: { x: 214, y: -132 } } as const;
export function placeFor({ who, how, rock }: Joined): Point { const { x, y } = USUALLY[how]; return rock?.at ?? { x: x * sideOf(who), y }; }
/** Puts a rock that joined us in an earlier contract beside Anvil again, as we left it. */
function bring(state: GameState, joined: Joined): void {
  const { who, how, rock } = joined, { map } = state.belt, [anvil] = map, id = Math.max(...map.map((spot) => spot.id)) + 1;
  // Without a map there are no other rocks at all.
  if (anvil === undefined) return;
  map.push({ id, name: rock?.name ?? 'the Hold', look: 'map-rock-5', owner: 'us', seen: true, rich: [], ice: true, find: false, salvage: 0, broken: false, x: anvil.x, y: anvil.y });
  let there: Colony;
  if (rock === undefined) there = { ...newRival(state, id, who, 1), owner: 'us', people: how === 'asked' ? COMMAND.housing : 0 };
  else {
    there = newColony(id, 'us', rock.site, rock.people, state.nextId);
    state.nextId += 1;
    for (const { kind, cell: at, hurt } of rock.buildings) {
      if (kind === 'command') { for (const b of there.buildings) b.hurt = hurt; continue; }
      there.buildings.push({ ...newBuilding(state.nextId, kind, at, BUILD_TICKS), hurt });
      state.nextId += 1;
    }
  }
  const at = placeFor(joined);
  addColony(state, there);
  clear(state, there, keptBy(at).theirs);
  state.joining.pieces.push({ rock: id, who, how, at, carts: [] });
  lieTogether(state);
  share(state, there);
}
/** The rocks that joined us, as they are now, for the next contract. */
function leave(state: GameState): readonly Joined[] | null {
  const all = state.joining.pieces.flatMap(({ rock, who, how, at }): Joined[] => {
    const there = colonyAt(state, rock);
    if (there === undefined) return [];
    const { site, people, buildings } = there;
    return [{ who, how, rock: { name: beltRock(state, rock)?.name ?? '', at, site, people, buildings: buildings.map(({ kind, cell: on, hurt }) => ({ kind, cell: on, hurt })) } }];
  });
  return all.length === 0 ? null : all;
}

const isPiece: Check = shape<Piece>({
  rock: count, who: one('hollum', 'grund'), how: one('asked', 'pushed'), at: shape<Point>({ x: number, y: number }), carts: list(shape<Cart>({ ore: one(...ORES), crates: count, left: count })),
});
const isLost: Check = shape<Coming['lost']>({ ours: list(count), theirs: list(count) });

export const joining: System = {
  slice: {
    name: 'joining',
    // Put together only when a save is read, because these files import one another.
    whole: (value) => shape<JoiningState>({ run: orNull(shape<Coming>({ ...wholeApproach, rock: count, who: one('hollum', 'grund'), lost: isLost })), pieces: list(isPiece), held: count, fell: (fell) => fell === undefined || count(fell) })(value),
  },
  start(state) { state.joining = { run: null, pieces: [], held: 0 }; },
  // Whoever is still to be won over in this contract cannot have come along already, and a harbour that lies ahead of us was never pushed in.
  carryIn(state, { joined }) {
    const { joins, harbour } = contractOf(state);
    for (const each of joined ?? []) if (each.who !== joins?.who && each.who !== harbour?.against.who) bring(state, each);
  },
  carryOut: (state) => ({ joined: leave(state) }),
  apply(state, command, events) {
    const { run } = state.joining;
    switch (command.type) {
      case 'join': {
        const { rock, how } = command, who = colonyAt(state, rock)?.owner;
        if (joinLacks(state, rock, how) !== null || (who !== 'hollum' && who !== 'grund')) return true;
        if (how === 'pushed') state.rocks[0].stores.ember -= burnsADay(state);
        beginJoin(state, rock, who, how, events);
        return true;
      }
      case 'line':
        if (run !== null) run.aim = Math.max(-1, Math.min(1, command.across)) * SIDE;
        return true;
      case 'lean':
        if (run !== null) { run.held = command.on && run.phase === 'closing'; run.pushing = command.on && run.phase === 'pressing' && run.mood === 'pushed'; }
        return true;
      case 'landed':
        if (run?.phase === 'resting') { run.phase = 'leaving'; run.since = 0; }
        return true;
      default: return false;
    }
  },
  step(state, events) {
    const { run, pieces } = state.joining;
    if (run !== null) { fly(state, run, events); return; }
    holdOff(state, events);
    if (pieces.length === 0) return;
    lieTogether(state);
    for (const piece of pieces) cart(state, piece, events);
  },
};
