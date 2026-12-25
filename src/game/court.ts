/**
 * The last contract: the patrols on the way to the courthouse, the guard round it and who comes to stand on which side,
 * and then the ending that the player chose, for as long as it takes. What is said of all this is in src/story.
 */
import type { EndingId } from '../story/endings';
import type { TruthId } from '../story/types';
import { beltRock, inPieces, type BeltRock } from './belt';
import { distance, type Point } from './board';
import type { Carry } from './carry';
import { count, flag, list, one, orNull, shape } from './check';
import { DAY } from './content';
import { newWarship } from './hulls';
import { launch, planRaid } from './raid';
import { beginRun } from './ram';
import { isBroken, RIVALS } from './relations';
import { stands } from './sides';
import { contractOf, isEnemy, lastDay, underAttack, type Colony, type GameState, type Rival, type Side } from './state';
import type { GameEvent, System } from './systems';

const TRUTHS: readonly TruthId[] = ['engineer', 'clerk', 'seller', 'vote', 'prospectus', 'family'], ENDINGS: readonly EndingId[] = ['ram', 'tell', 'sell'];
/** On the way there, among the guard, at the door with a choice to make, or in one of the endings. */
export type Phase = 'way' | 'guard' | 'door' | EndingId;
export interface CourtState {
  phase: Phase;
  /** The tick it began. */
  since: number;
  /** Whether we lie beside the courthouse, or drift where its slow orbit has left us. The guard waits for a raid to be gone, and nobody can be late meanwhile. Whoever flies away is on the way again. */
  reached: boolean;
  /** Who really kept the engines burning, and whether we have said so. */
  truth: TruthId;
  named: boolean;
  /** Whom we stood against in the contract before this one. */
  refused: Carry['refused'];
  /** Patrols that have set out for us. */
  patrols: number;
  /** How much of the guard has come. */
  waves: number;
  /** Who has come to stand beside us, and who has come to stop us. Settled as the guard rises. */
  beside: Rival[];
  against: Rival[];
  /** Whether whoever did it has been in touch, and whether what they do for us is done. */
  rang: boolean;
  helped: boolean;
  /** How the charter before this one ended. After a court has been flown into, its people are scattered, and come with fewer ships. */
  before: EndingId | null;
  /** The number of Helion's ship on the map, once it is there. */
  buyer: number | null;
}
export type CourtCommand =
  /** Chooses an ending, at the door. */
  | { readonly type: 'finish'; readonly how: EndingId }
  /** Pays Odo's raiders to change sides. The price is on the reply. */
  | { readonly type: 'hire' };
export type CourtEvent =
  | { readonly type: 'guardRose' | 'courtHelps' | 'atTheDoor' }
  | { readonly type: 'lastAct'; readonly how: EndingId };

/** The day of the first patrol, how long until the next, and how many ships are in each. */
const PATROLS = { first: 24, every: 20, ships: [1, 2, 2, 3] } as const;
/** So near on the map is at the courthouse. Beside a rock is 18. */
export const NEAR = 22;
/** Ships in each half of the guard. Everybody else who comes brings this many, once. */
const GUARD = { kryll: 3, angry: 1, others: 2, waits: 7 } as const;
/** How long it takes to read out the whole night, and when somebody comes to stop it. */
export const BROADCAST_DAYS = 20;
const SILENCERS = [{ day: 3, ships: 2 }, { day: 8, ships: 3 }, { day: 13, ships: 3 }, { day: 17, ships: 4 }] as const;
/** Days between two of those who come after the record on its way to be sold, and how many of them are planned ahead. They never stop coming. */
const CHASE = { first: 5, every: 5, ships: 2, many: 12 } as const;

export const isLast = (state: GameState): boolean => contractOf(state).goal.kind === 'reach';
/** The rock with the courthouse on it. */
export const courtRock = ({ belt: { map } }: GameState): BeltRock | undefined => map.find(({ look }) => look === 'map-tribunal');
const beside = (state: GameState, rock: BeltRock | undefined): boolean => { const [anvil] = state.belt.map; return state.burn.flight === null && anvil !== undefined && rock !== undefined && distance(anvil, rock) <= NEAR; };

export const atCourt = (state: GameState): boolean => beside(state, courtRock(state));

/** Who would stand where, if the guard rose now. */
export function whoComes(state: GameState): { readonly beside: readonly Rival[]; readonly against: readonly Rival[] } {
  const { relations: { trust }, court: { refused } } = state, of = (how: 'friend' | 'enemy'): Rival[] => RIVALS.filter((who) => !isBroken(state, who) && stands({ trust, refused }, who) === how);
  return { beside: of('friend'), against: of('enemy') };
}
/** Everybody has somebody in the record, so whoever is left comes after whoever sells it. */
const chaser = (state: GameState, turn: number): Rival | undefined => { const all = RIVALS.filter((who) => !isBroken(state, who)); return all[turn % all.length]; };
/** Whoever has most to lose, one after another. With no enemy left it is Helion, which has a department for it. */
function hostile(state: GameState, turn: number): Rival | 'helion' {
  const { beside: friends, against } = whoComes(state), all = [...new Set<Rival>([...(friends.includes('kryll') || isBroken(state, 'kryll') ? [] : ['kryll' as const]), ...against])];
  return all[turn % Math.max(1, all.length)] ?? 'helion';
}

/** The guard round the courthouse, in both its halves. */
export const guardShips = (state: GameState): number => { const { beside: friends, against } = whoComes(state); return isBroken(state, 'kryll') ? 0 : friends.includes('kryll') ? GUARD.kryll : 2 * (GUARD.kryll + (against.includes('kryll') ? GUARD.angry : 0)); };

function patrol(state: GameState, events: GameEvent[]): void {
  const { court } = state, due = (PATROLS.first - 1 + court.patrols * PATROLS.every) * DAY, ships = PATROLS.ships[Math.min(court.patrols, PATROLS.ships.length - 1)] ?? 2;
  // Each is planned a while ahead, so that everybody can see it coming.
  if (state.tick < due - PATROLS.first / 2 * DAY) return;
  planRaid(state, { who: hostile(state, court.patrols), rock: 0, ships, volleys: Math.min(4, ships), due }, events);
  court.patrols += 1;
}

/** Ships that come to fight for us, in the colours of whoever sent them. */
function join(state: GameState, colony: Colony, who: Side, many: number): void {
  for (let n = 0; n < many; n += 1) colony.ships.push(newWarship(state, 'us', 'raider', { x: 300 + n * 60, y: 180 + n * 50, heading: Math.PI }, { colours: who }));
}
/** Those of a side that have come against us fly for us from now on. */
function turn(colony: Colony, of: (side: Side) => boolean): void {
  colony.ships = colony.ships.map((ship) => (isEnemy(colony, ship) && of(ship.side) ? { ...ship, side: 'us', colours: ship.side, mode: 'attack', foe: null, target: null, volleys: 0 } : ship));
}
const goHome = (colony: Colony, share: number): void => {
  const guard = colony.ships.filter(({ side }) => side === 'kryll');
  for (const ship of guard.slice(0, Math.ceil(guard.length * share))) ship.mode = 'leave';
};
/** What whoever did it does for us in the end. Odo's raiders want to be paid first. */
function help(state: GameState, colony: Colony, events: GameEvent[]): void {
  const { court } = state;
  court.rang = true;
  switch (court.truth) {
    case 'engineer': join(state, colony, 'helion', 2); break;
    case 'clerk': goHome(colony, 0.5); break;
    case 'seller': return;
    case 'vote': join(state, colony, 'grund', 3); break;
    case 'prospectus':
      turn(colony, () => true);
      launch(state, colony, { who: 'helion', ships: 3, volleys: 2 }, events);
      break;
    case 'family': goHome(colony, 1); break;
  }
  court.helped = true;
  events.push({ type: 'courtHelps' });
}
/** One half of the guard, and whoever came with it. */
function rise(state: GameState, colony: Colony, events: GameEvent[]): void {
  const { court } = state, first = court.waves === 0, kryll = isBroken(state, 'kryll') || court.beside.includes('kryll') && !first ? 0 : GUARD.kryll + (court.against.includes('kryll') ? GUARD.angry : 0);
  const from = (who: Side, ships: number): void => { if (ships > 0) launch(state, colony, { who, ships, volleys: 3 }, events); };
  court.waves += 1;
  from('kryll', kryll);
  if (first) {
    for (const who of court.against) if (who !== 'kryll') from(who, GUARD.others);
    for (const who of court.beside) join(state, colony, who, GUARD.others);
    if (!underAttack(colony)) from('helion', GUARD.others);
  }
  // Whoever we named is there from the start. The others think about it for a while.
  if (court.rang ? court.helped && (court.truth === 'clerk' || court.truth === 'family') : court.named || !first) {
    if (court.truth === 'seller') from('hollum', GUARD.others);
    help(state, colony, events);
  }
}
function guard(state: GameState, events: GameEvent[]): void {
  const { court, rocks: [anvil] } = state, foes = anvil.ships.filter((ship) => isEnemy(anvil, ship) && ship.mode !== 'leave').length;
  if (court.waves < 2) { if (foes <= 1 || state.tick - court.since >= GUARD.waits * DAY) rise(state, anvil, events); return; }
  if (!underAttack(anvil)) enter(state, 'door', events);
}
function enter(state: GameState, phase: Phase, events: GameEvent[]): void {
  state.court.phase = phase;
  state.court.since = state.tick;
  if (phase === 'door') events.push({ type: 'atTheDoor' });
}

/** As far from us as there is room for it. */
function berth(state: GameState): Point {
  const { belt: { map } } = state, [anvil] = map, spots: Point[] = [];
  for (let x = 14; x <= 86; x += 6) for (let y = 14; y <= 126; y += 7) if (map.every((rock) => distance(rock, { x, y }) >= 24)) spots.push({ x, y });
  const far = (spot: Point): number => (anvil === undefined ? 0 : distance(spot, anvil));
  return spots.sort((a, b) => far(b) - far(a))[0] ?? { x: 50, y: 14 };
}
/** Plans one of those who come after the record. */
function chase(state: GameState, n: number, events: GameEvent[]): void {
  const who = chaser(state, n);
  if (who !== undefined) planRaid(state, { who, rock: 0, ships: CHASE.ships, volleys: 3, due: state.court.since + (CHASE.first + n * CHASE.every) * DAY }, events);
}
function begin(state: GameState, how: EndingId, events: GameEvent[]): void {
  const { court } = state, tribunal = courtRock(state);
  enter(state, how, events);
  events.push({ type: 'lastAct', how });
  if (how === 'ram' && tribunal !== undefined) beginRun(state, tribunal.id, events);
  if (how === 'tell') SILENCERS.forEach(({ day, ships }, n) => { planRaid(state, { who: n % 2 === 0 ? 'helion' : hostile(state, (n - 1) / 2), rock: 0, ships, volleys: 3, due: state.tick + day * DAY }, events); });
  if (how !== 'sell') return;
  court.buyer = Math.max(...state.belt.map.map(({ id }) => id)) + 1;
  state.belt.map.push({ ...berth(state), id: court.buyer, name: 'Helion’s ship', look: 'map-helion', owner: null, seen: true, rich: [], ice: false, find: false, salvage: 0, broken: false });
  for (let n = 0; n < CHASE.many; n += 1) chase(state, n, events);
}
/** Why the rock has to lie where it is, in words for the player. Null when it can fly. */
export function mustStay({ court: { phase } }: GameState): string | null {
  switch (phase) {
    case 'way': case 'ram': case 'sell': return null;
    case 'guard': return 'Not with the guard all round us';
    case 'door': return 'We are at the door. First choose how this ends';
    case 'tell': return 'The mast would fall over';
  }
}
/** Why the rock may not leave the courthouse for another place, when it could be back in so many `ticks`. Null when it may. The days count again for whoever leaves, and nobody loses by one tap. */
export const tooLate = (state: GameState, to: number | null, ticks: number): string | null =>
  (state.court.phase === 'way' && state.court.reached && to !== courtRock(state)?.id && state.tick + ticks >= lastDay(state) * DAY ? 'Too late to leave the courthouse' : null);
/** We leave by our own burn, to some other place. */
export function leaveCourt(state: GameState, to: number | null): void { if (to !== courtRock(state)?.id) state.court.reached = false; }
/** How far the ending has come, from 0 to 1. */
export function endingDone(state: GameState): number {
  const { court: { phase, since, buyer }, belt: { map } } = state, tribunal = courtRock(state);
  switch (phase) {
    case 'way': case 'guard': case 'door': return 0;
    case 'ram': return tribunal !== undefined && inPieces(state, tribunal.id) ? 1 : 0;
    case 'tell': return Math.min(1, (state.tick - since) / (BROADCAST_DAYS * DAY));
    case 'sell': return beside(state, map.find(({ id }) => id === buyer)) ? 1 : 0;
  }
}
/** The day of the broadcast, from 1. */
export const broadcastDay = ({ court: { since }, tick }: GameState): number => Math.min(BROADCAST_DAYS, Math.floor((tick - since) / DAY) + 1);

export const court: System = {
  slice: {
    name: 'court',
    // Put together only when a save is read, because these files import one another.
    whole: (value) => shape<CourtState>({
      phase: one('way', 'guard', 'door', ...ENDINGS), since: count, reached: flag, truth: one(...TRUTHS), named: flag, refused: one(null, 'hollum', 'grund'), patrols: count, waves: count,
      beside: list(one(...RIVALS)), against: list(one(...RIVALS)), rang: flag, helped: flag, before: one(null, ...ENDINGS), buyer: orNull(count),
    })(value),
  },
  start(state) { state.court = { phase: 'way', since: 0, reached: false, truth: 'clerk', named: false, refused: null, patrols: 0, waves: 0, beside: [], against: [], rang: false, helped: false, before: null, buyer: null }; },
  carryIn(state, { refused }) { state.court.refused = refused; },
  apply(state, command, events) {
    const { court } = state, [anvil] = state.rocks;
    if (command.type === 'finish') { if (court.phase === 'door') begin(state, command.how, events); return true; }
    if (command.type !== 'hire') return false;
    if (court.rang && !court.helped) { turn(anvil, (side) => side === 'hollum'); court.helped = true; events.push({ type: 'courtHelps' }); }
    return true;
  },
  step(state, events) {
    if (!isLast(state)) return;
    const { court } = state;
    if (court.phase === 'way') {
      const here = atCourt(state);
      court.reached ||= here;
      if (!here || underAttack(state.rocks[0])) { patrol(state, events); return; }
      Object.assign(court, whoComes(state));
      enter(state, 'guard', events);
      // Whoever was on the way to us is in the guard now.
      state.raid.coming = [];
      state.belt.journeys = state.belt.journeys.filter(({ kind, side }) => kind !== 'raid' || side === 'us');
      events.push({ type: 'guardRose' });
    }
    if (court.phase === 'guard') guard(state, events);
    // Another for each that is over, or whoever waits long enough would fly to Helion with nobody behind them.
    const long = state.tick - court.since, every = CHASE.every * DAY;
    if (court.phase === 'sell' && long > 0 && long % every === 0) chase(state, CHASE.many - 1 + long / every, events);
    // We turned away. The door is still there.
    if (court.phase === 'ram' && state.burn.run === null && endingDone(state) === 0) enter(state, 'door', events);
  },
};
/** The rock that must be left whole until its record has been read, and what is said about it. */
export const RECORD = 'The record is down there';
export const guardsRecord = (state: GameState, rock: number): boolean => isLast(state) && beltRock(state, rock)?.look === 'map-tribunal';
