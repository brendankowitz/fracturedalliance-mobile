/** Our ships: building and fitting them, sending them to other rocks, and what we call to them in a battle. */
import { count, flag, list, number, one, orNull, shape, text } from './check';
import { bringContempt, newContempt, planContempt, type ContemptState } from './contempt';
import { guardsRecord, RECORD } from './court';
import { DAY } from './content';
import { daysTo, inPieces, lateFee } from './belt';
import { CRAFT_HULLS, CRAFTS, cruise, fitted, HULL_NAMES, HULLS, hullOf, newShip, newWarship, PART_NAMES, PARTS, racksOf, type CraftHull, type Hull, type Part } from './hulls';
import { sendOff } from './journeys';
import { isWar } from './raid';
import { isSpared, provoke } from './relations';
import { garrison } from './rival';
import { barred } from './joining';
import { onOurSide, OUR_SIDE } from './sides';
import { barred as closed, isCourt } from './storm';
import { colonyAt, contractOf, underAttack, type Colony, type GameState, type Ship } from './state';
import type { Command, GameEvent, System } from './systems';
import { hauler } from './trade';
import { fireRacks } from './war';

/** Late Fee, which joins every fight. Every contract won with a map to fly over, and every named ship sunk is a medal, and every battle it barely came home from is a scar. */
export interface Flagship { readonly hull: CraftHull; readonly scars: number; readonly medals: number }
export const PLAIN_FLAGSHIP: Flagship = { hull: 'scout', scars: 0, medals: 0 };
export const FLAGSHIP = 'Late Fee';
/** The medals it takes before a crew may be trusted with a bigger hull. */
export const MEDALS_FOR: Readonly<Record<CraftHull, number>> = { scout: 0, fighter: 1, bastion: 3 };

/** One of our ships, wherever it is. In a battle a Ship with the same id flies for it. */
export interface Craft {
  readonly id: number;
  readonly name: string;
  hull: CraftHull;
  parts: readonly Part[];
  /** What is left of its hull, as a share. */
  whole: number;
  /** The rock it is at, or null between two. */
  at: number | null;
  /** The tick it is ready to fly. */
  ready: number;
  /** It stays behind to guard when the others are sent out. */
  stays: boolean;
  /** It has taken off in the raid that is on. Until that is over it cannot be mended, nor take off again with full racks. */
  flown: boolean;
}

export interface FleetState {
  flagship: Flagship;
  /** Late Fee is among them once there is a war to fly in. */
  ships: Craft[];
  /** Named ships we have destroyed. */
  sunk: string[];
  /** The gunship that hunts our haulers, in the contract that has one. */
  contempt: ContemptState | null;
  /** The last time the hauler had to keep out of a battle: the tick it left, or would have, and the tick it is back at the dock. That is null until the sky is clear. */
  away: { readonly from: number; readonly back: number | null } | null;
  /** The last tick in which the hauler lay at the dock. */
  tied: number | null;
}

export type FleetCommand =
  | { readonly type: 'buildShip'; readonly rock: number; readonly hull: CraftHull; readonly parts: readonly Part[] }
  | { readonly type: 'fitShip'; readonly ship: number; readonly parts: readonly Part[] }
  | { readonly type: 'mendShip'; readonly ship: number }
  | { readonly type: 'stay'; readonly ship: number }
  | { readonly type: 'refitFlagship'; readonly hull: CraftHull }
  | { readonly type: 'sendFleet'; readonly from: number; readonly to: number }
  | { readonly type: 'fireRacks' | 'withdraw'; readonly rock: number };

export type FleetEvent =
  | { readonly type: 'shipBuilt' | 'shipFitted'; readonly ship: number }
  | { readonly type: 'shipLost'; readonly name: string }
  | { readonly type: 'fleetSent' | 'fleetHome' | 'fleetTurned' | 'withdrawn'; readonly rock: number }
  /** A shield part has taken a hit. */
  | { readonly type: 'rippled'; readonly rock: number; readonly ship: number; readonly at: { readonly x: number; readonly y: number } }
  | { readonly type: 'rocket'; readonly rock: number; readonly side: GameSide; readonly at: { readonly x: number; readonly y: number } }
  | { readonly type: 'rammed' | 'racks' | 'rocketHit' | 'marked' | 'broadside' | 'vented' | 'dented'; readonly rock: number; readonly at: { readonly x: number; readonly y: number } }
  | { readonly type: 'sunk'; readonly rock: number; readonly ship: string; readonly at: { readonly x: number; readonly y: number } };
type GameSide = Colony['ships'][number]['side'];

/** What a fleet on the way carries, and the check for it in a save. */
export interface FleetLoad { readonly hulls: readonly Hull[]; readonly ships: readonly number[] }
export const fleetLoad = shape<FleetLoad>({ hulls: list(one(...HULL_NAMES)), ships: list(count) });

export const MOST_SHIPS = 6;
/** How often each of our ships goes for a building before it comes home. */
const PASSES = 3;
/** Steps of the map a day, for each unit of a ship's own speed. */
const MAP_SPEED = 0.2;
/** Ticks the hauler takes to come back once the sky is clear. */
const RETURNS = 0.9 * DAY;
/** Days until Helion sends another Late Fee. */
const REPLACED = 8;
const NAMES = ['Second Notice', 'Petty Cash', 'Small Print', 'Final Demand', 'Overdraft', 'Write-off', 'Grace Period', 'Bad Debt', 'Fine Margin', 'Cold Call'] as const;

/** Whether there is a dock to build ships in, and to see them. */
export const hasDock = (state: GameState): boolean => contractOf(state).views.includes('fleet');
export const isFlagship = (craft: Craft): boolean => craft.name === FLAGSHIP;
export const isReady = (state: GameState, craft: Craft): boolean => craft.ready <= state.tick;
export const hasBerth = (state: GameState): boolean => state.fleet.ships.length < MOST_SHIPS;
export const craftAt = (state: GameState, rock: number): Craft[] => state.fleet.ships.filter((craft) => craft.at === rock);
export const partsCost = (parts: readonly Part[]): number => parts.reduce((sum, part) => sum + PARTS[part].cost, 0);
export const shipCost = (hull: CraftHull, parts: readonly Part[]): number => CRAFTS[hull].cost + partsCost(parts);
/** What changing its parts costs. Whatever is taken off pays back half. */
export function fitCost(craft: Craft, parts: readonly Part[]): number {
  return PART_NAMES.reduce((sum, part) => { const more = fitted(parts, part) - fitted(craft.parts, part); return sum + PARTS[part].cost * (more > 0 ? more : more / 2); }, 0);
}
export const mendCost = (craft: Craft): number => Math.ceil(((1 - craft.whole) * (CRAFTS[craft.hull].cost * 0.4 + 40)) / 10) * 10;

/** Late Fee, where there is a war for it to fly in. Elsewhere it only scouts. */
export const lateFeeOf = (state: GameState): Craft | undefined => state.fleet.ships.find(isFlagship);
/** The rock Late Fee is flying over, where there is no war. */
const aloft = (state: GameState): Colony | undefined => state.rocks.find(({ ships }) => ships.some((ship) => ship.flagship));
/** Why it cannot go scouting from a rock, in words for the player. Null when it can. */
export function lateFeeStays(state: GameState, from: number): string | null {
  const own = lateFeeOf(state);
  if (own === undefined) { const over = aloft(state); return over === undefined ? null : underAttack(over) ? 'Late Fee stays until the raid is over' : 'Late Fee is still landing'; }
  return !isReady(state, own) ? 'Late Fee is not ready yet' : own.at === null || flying(state, own.id) ? 'Late Fee is with the fleet' : own.at !== from ? 'Late Fee is on another rock' : own.flown ? 'Late Fee stays until the raid is over' : null;
}

/** Who goes when the fleet is sent from a rock. Whoever has fought in a raid stays until it is over, or a round trip would fill its racks again. */
export const sailors = (state: GameState, from: number): Craft[] => craftAt(state, from).filter((craft) => isReady(state, craft) && !craft.stays && !craft.flown);
/** Days for a fleet to get there, at the pace of its slowest ship. */
export function fleetDays(state: GameState, from: number, to: number, crafts: readonly Craft[]): number {
  const pace = Math.min(...crafts.map(({ hull, parts }) => cruise(state, { hull, parts, side: 'us' })));
  return Math.max(1.5, daysTo(state, from, to, pace * MAP_SPEED));
}
/** The rock where our ships are fighting now, if they are. */
export const battleAt = (state: GameState): Colony | undefined =>
  state.rocks.find(({ ships, owner }) => ships.some((s) => s.side === 'us') && ships.some((s) => (s.side === owner) !== (owner === 'us')));

function newCraft(state: GameState, name: string, hull: CraftHull, parts: readonly Part[], ready: number): void {
  state.fleet.ships.push({ id: state.nextId, name, hull, parts, whole: 1, at: 0, ready, stays: false, flown: false });
  state.nextId += 1;
}
const spareName = (state: GameState): string => NAMES.find((name) => !state.fleet.ships.some((craft) => craft.name === name)) ?? 'Cold Call';

/** Everyone at a rock of ours takes off to defend it, but for those who have already flown in this raid. */
export function scramble(state: GameState, colony: Colony, who: readonly Craft[] = craftAt(state, colony.rock)): void {
  if (!isWar(state)) {
    // Late Fee turns back if it was on its way home from the raid before.
    const here = colony.ships.find((ship) => ship.flagship);
    if (here !== undefined) here.mode = 'attack';
    // It is in one place at a time: out scouting, or over another rock, it cannot help here.
    else if (lateFee(state) === undefined && aloft(state) === undefined) colony.ships.push({ ...newShip(state, 'us', state.fleet.flagship.hull, { x: -330, y: 170, heading: -0.5 }), flagship: true });
    return;
  }
  const crafts = who.filter((craft) => isReady(state, craft) && !craft.flown);
  // Whoever is still on the way home from the raid before turns round.
  const inAir = (craft: Craft): Ship | undefined => colony.ships.find((ship) => ship.id === craft.id);
  for (const craft of crafts) {
    const ship = inAir(craft);
    if (ship !== undefined) { craft.flown = true; ship.mode = 'form'; ship.racks = racksOf(state, ship.parts); }
  }
  takeOff(state, colony, crafts.filter((craft) => inAir(craft) === undefined), 0);
}
/** An arrowhead from below, already in order. */
function takeOff(state: GameState, colony: Colony, crafts: readonly Craft[], volleys: number): void {
  crafts.forEach((craft, n) => {
    const { id, hull, parts, whole } = craft;
    craft.flown = true;
    const row = Math.ceil(n / 2), wide = crafts.some((other) => other.hull === 'bastion') ? 2 : 1, x = (n % 2 === 0 ? 1 : -1) * row * 46 * wide;
    colony.ships.push(newWarship(state, 'us', hull, { x, y: 250 + row * 40 * wide, heading: -Math.PI / 2 }, { id, parts, volleys, hp: whole * hullOf(state, { hull, side: 'us' }), mode: 'form' }));
  });
}

/** Whether the gunship is asleep at a rock. */
export const isHome = ({ fleet: { contempt } }: GameState, rock: number): boolean => contempt !== null && contempt.lair === rock && contempt.next !== null && contempt.hp > 0;
/** Whether sending the fleet to a rock breaks a truce. Fighting the gunship never does, so while it is at home a truce leaves the fleet alone with it. */
export function breaksTruce(state: GameState, rock: number): boolean {
  const owner = colonyAt(state, rock)?.owner;
  return owner !== undefined && isSpared(state, owner) && !isHome(state, rock);
}

/** Our fleet arrives over a rock that is not ours. Whoever lives there comes up to meet it. */
function assault(state: GameState, colony: Colony, crafts: readonly Craft[], events: GameEvent[]): void {
  // Under a truce their ships stay down and their turrets quiet, and we leave their buildings alone.
  const truce = isSpared(state, colony.owner), court = isCourt(state, colony.rock);
  if (colony.owner !== 'us' && !truce) provoke(state, colony.owner, events);
  // The court has a guard of its own (storm.ts), and nobody fires on the courthouse.
  if (!truce && !court) for (const ship of garrison(state, colony)) colony.ships.push(ship);
  if (isHome(state, colony.rock)) bringContempt(state, colony);
  takeOff(state, colony, crafts, truce || court ? 0 : PASSES);
  events.push({ type: 'raid', rock: colony.rock, who: 'us' });
}

function depart(state: GameState, crafts: readonly Craft[], from: number, to: number, events: GameEvent[]): void {
  const due = state.tick + Math.ceil(fleetDays(state, from, to, crafts) * DAY);
  for (const craft of crafts) craft.at = null;
  sendOff(state, { kind: 'fleet', side: 'us', from, to, due, load: { hulls: crafts.map((craft) => craft.hull), ships: crafts.map((craft) => craft.id) } }, events);
}

/** Why the fleet cannot be sent there, in words for the player. Null when it can. */
export function stuck(state: GameState, from: number, to: number): string | null {
  const target = colonyAt(state, to);
  if (target === undefined || from === to || inPieces(state, to)) return 'Nobody lives there';
  if (onOurSide(state, to)) return OUR_SIDE;
  if (barred(state, to) !== null) return barred(state, to);
  if (guardsRecord(state, to)) return RECORD;
  const court = closed(state, to, 'ships');
  if (court !== null) return court;
  if (sailors(state, from).length === 0) return 'No ship is ready to go';
  return colonyAt(state, from)?.ships.some((ship) => ship.side === 'us') === true ? 'The fleet is in a battle' : null;
}

/** Whether these parts fit a hull. */
const fits = (hull: CraftHull, parts: readonly Part[]): boolean => parts.length <= CRAFTS[hull].mounts && parts.every((part) => PART_NAMES.includes(part));
const flying = (state: GameState, id: number): boolean => state.rocks.some((colony) => colony.ships.some((ship) => ship.id === id));

function apply(state: GameState, command: Command, events: GameEvent[]): boolean {
  const { fleet } = state;
  switch (command.type) {
    case 'buildShip': {
      const { hull, parts } = command, cost = shipCost(hull, parts);
      if (colonyAt(state, command.rock)?.owner !== 'us' || !hasBerth(state) || !fits(hull, parts) || cost > state.credits) return true;
      state.credits -= cost;
      newCraft(state, spareName(state), hull, [...parts], state.tick + CRAFTS[hull].days * DAY);
      events.push({ type: 'shipFitted', ship: state.nextId - 1 });
      return true;
    }
    case 'fitShip': case 'mendShip': case 'stay': {
      const craft = fleet.ships.find(({ id }) => id === command.ship);
      if (craft === undefined || craft.at === null || craft.flown || flying(state, craft.id)) return true;
      if (command.type === 'stay') { craft.stays = !craft.stays; events.push({ type: 'shipFitted', ship: craft.id }); return true; }
      const cost = command.type === 'mendShip' ? mendCost(craft) : fitCost(craft, command.parts);
      if (cost > state.credits || (command.type === 'fitShip' && !fits(craft.hull, command.parts))) return true;
      state.credits -= cost;
      if (command.type === 'mendShip') craft.whole = 1; else craft.parts = [...command.parts];
      events.push({ type: 'shipFitted', ship: craft.id });
      return true;
    }
    case 'refitFlagship': {
      const craft = fleet.ships.find(isFlagship), { hull } = command, bigger = CRAFT_HULLS.indexOf(hull) > CRAFT_HULLS.indexOf(fleet.flagship.hull);
      if (craft === undefined || craft.at === null || flying(state, craft.id) || !bigger || fleet.flagship.medals < MEDALS_FOR[hull]) return true;
      fleet.flagship = { ...fleet.flagship, hull };
      craft.hull = hull;
      events.push({ type: 'shipFitted', ship: craft.id });
      return true;
    }
    case 'sendFleet':
      if (stuck(state, command.from, command.to) !== null) return true;
      if (breaksTruce(state, command.to)) { const owner = colonyAt(state, command.to)?.owner; if (owner !== undefined && owner !== 'us') provoke(state, owner, events); }
      depart(state, sailors(state, command.from), command.from, command.to, events);
      events.push({ type: 'fleetSent', rock: command.to });
      return true;
    case 'fireRacks': case 'withdraw': {
      const colony = colonyAt(state, command.rock);
      if (colony === undefined) return true;
      if (command.type === 'fireRacks') { fireRacks(state, colony, events); return true; }
      for (const ship of colony.ships) if (ship.side === 'us') ship.mode = 'leave';
      events.push({ type: 'withdrawn', rock: colony.rock });
      return true;
    }
    case 'effect':
      if (!('ship' in command.effect)) return false;
      // Even a present needs a berth.
      if (!hasBerth(state)) return true;
      newCraft(state, spareName(state), command.effect.ship, ['gun'], state.tick);
      events.push(command);
      return true;
    default: return false;
  }
}

/** What a battle did to a ship stays with it. */
function takeStock(state: GameState, events: GameEvent[]): void {
  const { fleet } = state;
  for (const { rock, ships } of state.rocks) for (const ship of ships) {
    const craft = ship.side === 'us' ? fleet.ships.find(({ id }) => id === ship.id) : undefined;
    if (craft === undefined) continue;
    const whole = Math.max(0, Math.min(1, ship.hp / ship.most));
    if (isFlagship(craft) && craft.whole >= 0.4 && whole < 0.4 && whole > 0) fleet.flagship = { ...fleet.flagship, scars: fleet.flagship.scars + 1 };
    craft.whole = whole;
    craft.at = rock;
  }
  for (const event of events) {
    if (event.type !== 'shipDown') continue;
    const lost = fleet.ships.find(({ id }) => id === event.ship);
    if (lost === undefined) continue;
    fleet.ships = fleet.ships.filter((craft) => craft !== lost);
    events.push({ type: 'shipLost', name: lost.name });
    if (!isFlagship(lost)) continue;
    fleet.flagship = PLAIN_FLAGSHIP;
    fleet.ships.unshift({ ...lost, hull: 'scout', parts: ['gun'], whole: 1, at: 0, stays: false, flown: false, id: state.nextId, ready: state.tick + REPLACED * DAY });
    state.nextId += 1;
  }
}

/** Ships are back at a rock of ours, and take off again at once if it is being raided. */
function land(state: GameState, rock: number, crafts: readonly Craft[]): void {
  const colony = colonyAt(state, rock);
  for (const own of crafts) own.at = rock;
  if (colony !== undefined && underAttack(colony)) scramble(state, colony, crafts);
}

/** Ships over a rock of somebody else's with nothing left to do there fly home, and so do those whose rock we have lost. */
function comeHome(state: GameState, events: GameEvent[]): void {
  for (const { rock, owner, ships } of state.rocks) {
    const here = owner === 'us' || ships.some((ship) => ship.side === 'us') ? [] : craftAt(state, rock);
    if (here.length > 0) depart(state, here, rock, 0, events);
  }
  const lost = state.fleet.ships.find(({ at }) => at !== null && colonyAt(state, at) === undefined)?.at ?? null;
  if (lost !== null) depart(state, craftAt(state, lost), lost, 0, events);
}

const craft = shape<Craft>({
  id: count, name: text, hull: one(...CRAFT_HULLS), parts: list(one(...PART_NAMES)), whole: number, at: orNull(count), ready: count, stays: flag, flown: flag,
});

export const fleet: System = {
  slice: {
    name: 'fleet',
    whole: shape<FleetState>({
      flagship: shape<Flagship>({ hull: one(...CRAFT_HULLS), scars: count, medals: count }), ships: list(craft), sunk: list(text), away: orNull(shape<NonNullable<FleetState['away']>>({ from: count, back: orNull(count) })), tied: orNull(count),
      contempt: orNull(shape<ContemptState>({ hp: (value) => number(value) && Number(value) <= HULLS.contempt.hp, act: count, lair: count, next: orNull(count), dented: count })),
    }),
    entries: { ships: { parts: [], whole: 1, at: 0, ready: 0, stays: false, flown: false } },
  },
  start(state) {
    state.fleet = { flagship: PLAIN_FLAGSHIP, ships: [], sunk: [], contempt: newContempt(state), away: null, tied: null };
    if (isWar(state)) newCraft(state, FLAGSHIP, PLAIN_FLAGSHIP.hull, ['gun'], 0);
  },
  carryIn(state, { flagship }) {
    state.fleet.flagship = flagship;
    for (const own of state.fleet.ships) if (isFlagship(own)) own.hull = flagship.hull;
  },
  carryOut: ({ fleet: { flagship, ships, sunk } }) => ({ flagship: ships.some(isFlagship) ? { ...flagship, medals: flagship.medals + 1 + sunk.length } : flagship }),
  apply,
  step(state, events) {
    takeStock(state, events);
    for (const own of state.fleet.ships) {
      const here = own.at === null ? undefined : colonyAt(state, own.at);
      if (own.flown && (here === undefined || !underAttack(here))) own.flown = false;
      if (own.ready === state.tick) events.push({ type: 'shipBuilt', ship: own.id });
    }
    const [anvil] = state.rocks, raided = isWar(state) && underAttack(anvil);
    const { away } = state.fleet;
    if (raided && away?.back !== null) {
      const back = away?.back ?? 0;
      // While it waits out the last battle it is away already. If it is on its way back in, it turns round at the dock.
      state.fleet.away = { from: away !== null && back > state.tick + 1 && hauler(state).ticks !== back - state.tick ? away.from : Math.max(state.tick + 1, back), back: null };
    }
    if (!raided && away?.back === null) state.fleet.away = { ...away, back: Math.max(state.tick, away.from) + RETURNS };
    // Whoever is ready while a raid is overhead takes off at once.
    if (raided) scramble(state, anvil, state.fleet.ships.filter(({ ready, at }) => ready === state.tick && at === 0));
    // Without a dock, Late Fee goes to a raid that is still on as soon as it is home again.
    if (!isWar(state)) { const raidedNow = state.rocks.find((colony) => colony.owner === 'us' && colony.ships.some(({ side, mode }) => side !== 'us' && mode !== 'leave')); if (raidedNow !== undefined && aloft(state) === undefined) scramble(state, raidedNow); }
    const late = lateFeeOf(state);
    for (const event of [...events]) {
      if (event.type !== 'arrived' || event.journey.side !== 'us') continue;
      // Late Fee is back from scouting, and may land in the middle of a raid.
      if (event.journey.kind === 'scout' && late !== undefined && colonyAt(state, event.journey.to)?.owner === 'us') land(state, event.journey.to, [late]);
      if (event.journey.kind !== 'fleet') continue;
      const { to, load } = event.journey, colony = colonyAt(state, to), here = state.fleet.ships.filter(({ id }) => load.ships.includes(id));
      if (here.length === 0) continue;
      // The rock was lost while they were on their way, or lies in pieces.
      if (colony === undefined || inPieces(state, to)) { depart(state, here, to, 0, events); events.push({ type: 'fleetTurned', rock: to }); continue; }
      // It was sent for the gunship alone, under a truce, and that has gone out.
      if (breaksTruce(state, to)) { depart(state, here, to, 0, events); events.push({ type: 'fleetTurned', rock: to }); continue; }
      if (colony.owner === 'us') { events.push({ type: 'fleetHome', rock: to }); land(state, to, here); continue; }
      for (const own of here) own.at = to;
      assault(state, colony, here, events);
    }
    comeHome(state, events);
    planContempt(state, events);
  },
};
