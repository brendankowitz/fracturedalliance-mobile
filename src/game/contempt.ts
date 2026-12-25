/**
 * The gunship Contempt of Court. It comes for our haulers in three acts, one for each third of its hull, and goes home
 * to look at itself between them. Each broadside is announced: lamps, a red line to whatever it means, and then the
 * guns. After it the vents stand open, and for that long it takes eight times the damage.
 */
import { cos, headingOf, sin } from './angle';
import { inPieces } from './belt';
import { distance, FLAT, ground, touches, turnBetween, type Point } from './board';
import { DAY, HAULER, TICKS_PER_SECOND } from './content';
import { HULLS, newWarship, WAR } from './hulls';
import { sendOff } from './journeys';
import { clearDay, ALTITUDE, inPicture, pickTarget, warning } from './raid';
import { contractOf, NOBODY, type Colony, type GameState, type Ship } from './state';
import type { GameEvent } from './systems';
import { bank, chance, fan, flyOn, foesOf, gunOf } from './war';

export const CONTEMPT = 'Contempt of Court';
export interface ContemptState {
  hp: number;
  /** How many thirds of its hull it has lost for good. */
  act: number;
  /** The rock it sleeps at. */
  readonly lair: number;
  /** The tick it next arrives over Anvil, or null while it is on its way or here. */
  next: number | null;
  /** How often it has gone home damaged. */
  dented: number;
}

const MOST = HULLS.contempt.hp;
/** Ticks: warning lights, then the guns, then the vents, then peace. */
export const BROADSIDE = { warns: 60, shots: 6, apart: 4, vents: 130, rest: [70, 45, 15] } as const;
const FIRES = BROADSIDE.shots * BROADSIDE.apart;
/** How far off its nose may be when the guns go, and how long it holds its fire to bring that round. */
const AIMED = 0.14, HOLDS = 100;
/** Whatever is nearer than this is inside the muzzles, or soon will be. */
export const NEAREST = WAR.contempt.reach + 36;
/** How long it stays when nobody stops it. */
const STAYS = 40 * TICKS_PER_SECOND;
/**
 * What gets through its armour while the vents are shut, and while they stand open, by act, for guns and for missiles.
 * For the last act it has welded plates over them. Missiles burst on those, and so do the shots of a ship that was
 * built without a gun part. Twin guns go straight through.
 */
const SHUT = 0.25, OPEN = { gun: [3.4, 3.4, 4.6], rocket: [1.7, 1.7, 0.35] } as const;
export const armourOf = (state: GameState, ship: Ship, by: keyof typeof OPEN): number => (ship.vent > 0 ? OPEN[by][state.fleet.contempt?.act ?? 0] ?? 1 : SHUT);
/** What is left of a shot from a ship without a gun part. */
export const scratch = (state: GameState, foe: Ship): number => (foe.hull === 'contempt' && state.fleet.contempt?.act === 2 ? 0.1 : 1);
/** Ships that come with it, by act. */
const BAILIFFS = [0, 2, 3] as const;
/** Hull it mends in a day, by act, but never beyond the act it is in. The last third has to go in one or two good fights, and not be worn down by a few ships that keep coming back. */
const MENDS = [1, 1, 4] as const;
/** How long it stays at home after a hunt. That lets every other hauler through, so there is always something to earn. */
const REST = 14 * DAY;
/** The hull at which an act is over, and how much more than that it sets off with at the least. */
const endOf = (act: number): number => (MOST * (2 - act)) / 3;
const FIT = 10;
/** How far out of line a shot can go. */
const SLIP = 0.3;
const headingTo = (a: Point, b: Point): number => headingOf((b.y - a.y) / FLAT, b.x - a.x);
/** The first hauler it comes for, and how long after that has docked. */
const FIRST = 2, AFTER = DAY;

/** When it can be here for a hauler that docks at or after a tick. */
function nextHunt(state: GameState, from: number): number {
  const every = state.rules.haulerEvery * DAY, first = (HAULER.first - 1) * DAY + AFTER;
  return first + every * Math.max(FIRST, Math.ceil((from - first) / every));
}

export function newContempt(state: GameState): ContemptState | null {
  const { goal } = contractOf(state), lair = state.belt.map.find(({ owner }) => owner === 'kryll')?.id;
  return goal.kind !== 'destroyShip' || lair === undefined ? null : { hp: MOST, act: 0, lair, next: nextHunt(state, 0), dented: 0 };
}

/** Brings it into the sky over a rock: on a hunt, or at home when we come to it. There is only one, so while it is still over another rock, or on its way, nobody is at home. */
export function bringContempt(state: GameState, colony: Colony): void {
  const it = state.fleet.contempt, away = state.rocks.some(({ ships }) => ships.some(({ hull }) => hull === 'contempt')) || state.belt.journeys.some(({ kind, load }) => kind === 'raid' && 'contempt' in load && load.contempt);
  if (it === null || it.hp <= 0 || away) return;
  it.next = null;
  const ship = newWarship(state, 'kryll', 'contempt', { x: 60, y: -640, heading: Math.PI / 2 }, { hp: it.hp });
  ship.coast = STAYS;
  ship.cool = 80;
  ship.way = { x: 70, y: -250 };
  colony.ships.push(ship);
  if (colony.owner !== 'us') return;
  for (let n = 0; n < (BAILIFFS[it.act] ?? 0); n += 1) colony.ships.push(newWarship(state, 'kryll', 'raider', { x: -110 + n * 80, y: -560 - n * 60, heading: Math.PI / 2 }, { volleys: 2 }));
}

/** Once a tick: mending at home, if there is one, and setting off for the next hauler. */
export function planContempt(state: GameState, events: GameEvent[]): void {
  const it = state.fleet.contempt;
  if (it === null || it.next === null || it.hp <= 0) return;
  if (state.tick % DAY === 0 && !inPieces(state, it.lair)) it.hp = Math.min((MOST * (3 - it.act)) / 3, it.hp + (MENDS[it.act] ?? 0));
  if (it.next - state.tick > warning(state)) return;
  // Any lower and the first scratch would send it home again.
  if (it.act < 2) it.hp = Math.max(it.hp, endOf(it.act) + FIT);
  sendOff(state, { kind: 'raid', side: 'kryll', from: it.lair, to: 0, due: it.next, load: { ships: 1, volleys: 0, contempt: true } }, events);
  it.next = null;
}

/** What its guns are on, in the picture. Null when they are on nothing. */
export const markOf = (colony: Colony, ship: Ship): Point | null => (ship.charge === 0 ? null : meant(colony, ship));
function meant(colony: Colony, ship: Ship): Point | null {
  const foe = colony.ships.find((s) => s.id === ship.foe);
  return foe !== undefined ? inPicture(foe, ALTITUDE) : ship.target !== null ? inPicture(ground(ship.target), 14) : null;
}
const awayFrom = (ship: Ship, to: Point): number => distance(inPicture(ship, ALTITUDE), to);

/** Whom the next broadside is for: our ships and our buildings in turn, but nobody who is too near to be hit. */
function mark(state: GameState, colony: Colony, ship: Ship): boolean {
  const foes = foesOf(colony, ship).filter((foe) => awayFrom(ship, inPicture(foe, ALTITUDE)) > NEAREST), hunting = colony.owner === 'us', far = colony.buildings.filter((b) => awayFrom(ship, inPicture(ground(b.cell), 14)) > NEAREST);
  ship.foe = ship.target = null;
  if (foes.length > 0 && (!hunting || ship.volleys % 2 === 1)) ship.foe = chance(state, (rng) => foes[Math.floor(rng.next() * foes.length)]?.id ?? null);
  else if (hunting && far.length > 0) ship.target = pickTarget(state, { ...colony, buildings: far }, new Set());
  return ship.foe !== null || ship.target !== null;
}

function fire(colony: Colony, ship: Ship, n: number, events: GameEvent[]): void {
  const mark = meant(colony, ship), from = gunOf(ship, n);
  if (mark === null) return;
  // The guns do not turn. Whoever has flown out of the line by now is missed.
  const reach = distance(from, mark), slip = Math.abs(turnBetween(ship.heading, headingTo(from, mark))) > SLIP;
  const to = slip ? { x: from.x + cos(ship.heading) * reach, y: from.y + sin(ship.heading) * reach * FLAT } : mark, foe = colony.ships.find((s) => s.id === ship.foe), life = Math.max(4, Math.round(distance(from, to) / 30));
  let target: number = slip ? NOBODY : foe?.id ?? NOBODY, at = { x: to.x + (n % 2 === 0 ? 8 : -8), y: to.y + ((n * 5) % 9) - 4 };
  // Of the six shots, one falls on the building it marked, and every other time one on a building beside it.
  const cell = slip || ship.target === null ? undefined : n === 1 ? ship.target : n === 4 && ship.volleys % 2 === 1 ? colony.buildings.find((b) => b.kind !== 'command' && touches(b.cell, ship.target ?? -1))?.cell : undefined;
  if (cell !== undefined) { target = cell; at = inPicture(ground(cell), 14); }
  colony.shots.push({ side: ship.side, kind: 'slug', sky: cell === undefined, damage: HULLS.contempt.damage, from, to: at, target, life, age: 0 });
  events.push({ type: 'fired', rock: colony.rock, side: ship.side, at: from, building: null });
}

/** It does not go down at once. */
function fallApart(state: GameState, colony: Colony, ship: Ship, events: GameEvent[]): void {
  const here = inPicture(ship, ALTITUDE), { rock } = colony;
  ship.coast -= 1;
  ship.spin += (0.012 - ship.spin) * 0.02;
  ship.heading += ship.spin;
  ship.speed *= 0.99;
  ship.x += (cos(ship.heading) * ship.speed) / TICKS_PER_SECOND;
  ship.y += (sin(ship.heading) * ship.speed) / TICKS_PER_SECOND + 0.35;
  ship.hp = 1;
  if (ship.coast % 9 === 0) chance(state, (rng) => { events.push({ type: 'rocketHit', rock, at: { x: here.x + (rng.next() - 0.5) * 110, y: here.y + (rng.next() - 0.5) * 70 } }); });
  if (ship.coast > 0) return;
  ship.hp = 0;
  events.push({ type: 'shipDown', rock, ship: ship.id, at: here });
  if (state.fleet.contempt !== null) state.fleet.contempt.hp = 0;
  state.fleet.sunk.push(CONTEMPT);
  events.push({ type: 'sunk', rock, ship: CONTEMPT, at: here });
}

export function stepContempt(state: GameState, colony: Colony, ship: Ship, events: GameEvent[]): void {
  if (ship.mode === 'dying') { fallApart(state, colony, ship, events); return; }
  const it = state.fleet.contempt, { rock } = colony, hunting = colony.owner === 'us', turn = HULLS.contempt.turn;
  if (it === null) { ship.mode = 'leave'; return; }
  it.hp = ship.hp;
  ship.vent = Math.max(0, ship.vent - 1);
  if (ship.mode === 'leave') { bank(ship, { x: ship.x * 1.1, y: -1400 }, turn * 1.4); flyOn(state, ship, 1.9); return; }

  // A third of its hull gone is the end of an act. On a hunt it goes home, and at home it fights on.
  const end = endOf(it.act);
  if (it.act < 2 && ship.hp <= end) {
    if (hunting) ship.hp = it.hp = end;
    it.act += 1;
    it.dented += 1;
    events.push({ type: 'dented', rock, at: inPicture(ship, ALTITUDE) });
    if (hunting) { retreat(state, ship); return; }
  }
  if (!hunting && !colony.ships.some((s) => s.side !== ship.side)) { retreat(state, ship); return; }
  if (hunting) { ship.coast -= 1; if (ship.coast <= 0 && ship.charge === 0) { retreat(state, ship); return; } }

  if (ship.charge > 0) {
    const to = markOf(colony, ship);
    // Its nose follows the red line. The line is in the picture, so it is taken down to the ground plane again.
    const off = to === null ? 0 : bank(ship, { x: to.x, y: (to.y + ALTITUDE) / FLAT }, turn * 1.6);
    if (ship.charge === FIRES && to !== null && ship.cool < HOLDS && (off > AIMED || awayFrom(ship, to) < NEAREST)) ship.cool += 1;
    // Whoever it meant is gone, or it never came round: no broadside, only the heat of it.
    else if (ship.charge >= FIRES && (to === null || ship.cool >= HOLDS)) vent(state, colony, ship, events);
    else {
      if (ship.charge === FIRES) events.push({ type: 'broadside', rock, at: gunOf(ship, 0) });
      ship.charge -= 1;
      if (ship.charge < FIRES && ship.charge % BROADSIDE.apart === 0) fire(colony, ship, ship.charge / BROADSIDE.apart, events);
      if (ship.charge === 0) vent(state, colony, ship, events);
    }
    flyOn(state, ship, 0.35);
    return;
  }
  ship.cool = Math.max(0, ship.cool - 1);
  if (ship.cool === 0 && ship.y > -330 && mark(state, colony, ship)) {
    ship.charge = BROADSIDE.warns + FIRES;
    events.push({ type: 'marked', rock, at: inPicture(ship, ALTITUDE) });
  }
  if (distance(ship, ship.way) < 55) ship.way = { x: ship.way.x > 0 ? -85 : 85, y: ship.way.y < -200 ? -165 : -275 };
  bank(ship, ship.way, turn);
  flyOn(state, ship, 1);
}

/** The end of a broadside: it has to let the heat out, whoever is near. */
function vent(state: GameState, colony: Colony, ship: Ship, events: GameEvent[]): void {
  const act = state.fleet.contempt?.act ?? 0, foes = foesOf(colony, ship);
  ship.charge = 0;
  ship.volleys += 1;
  ship.vent = BROADSIDE.vents;
  ship.cool = BROADSIDE.vents + (BROADSIDE.rest[act] ?? 0);
  if (act === 2 && foes.length > 0) fan(state, colony, ship, 6, (n) => foes[n % foes.length]?.id ?? null);
  events.push({ type: 'vented', rock: colony.rock, at: inPicture(ship, ALTITUDE) });
}

function retreat(state: GameState, ship: Ship): void {
  ship.mode = 'leave';
  ship.charge = 0;
  goHome(state);
}
/** Back at its berth, it rests before it comes again. */
export function goHome(state: GameState): void {
  const it = state.fleet.contempt;
  if (it !== null) it.next = clearDay(state, null, 0, nextHunt(state, state.tick + REST));
}
