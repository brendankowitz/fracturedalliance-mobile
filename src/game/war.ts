/**
 * Ships that fight one another, in every contract with a map. Each flies itself: it swings onto its target, fires
 * forwards on the way in, breaks off in a curve before it touches, and comes round again. With nobody left to fight,
 * defenders fly in formation and attackers go for the buildings.
 */
import { cos, headingOf, sin } from './angle';
import { distance, ground, turnBetween, type Point } from './board';
import { armourOf, scratch, stepContempt } from './contempt';
import { salvage } from './colony';
import { TICKS_PER_SECOND } from './content';
import { cruise, fitted, GUN_ADDS, hullOf, lookOf, OVERDRIVE, RACK, RAM, SHIELD_PART, WAR } from './hulls';
import { ALTITUDE, inPicture, pickTarget } from './raid';
import { createRng, type Rng } from './rng';
import { isGuarded } from './storm';
import { at, NOBODY, type Colony, type GameState, type Rocket, type Ship } from './state';
import type { GameEvent } from './systems';

const PER_TICK = 1 / TICKS_PER_SECOND;
/** The part of the sky a phone shows, on the ground plane. Ships turn round before they leave it. */
const ARENA = { x: 0, y: -160, across: 160, down: 240 } as const;
/** How far up the sky a ship can be and still be fought. */
export const FAR = -440;
/** How close an enemy comes before a formation breaks. */
const BREAK = 270;
/** Ticks after which a ship that cannot catch its target flies out and tries again, and of the lap after a battle. */
const PATIENCE = 170, LAP = 100;
/** Points of the picture a shot covers in a tick. */
const ROUND = 26;

/** Uses the game's own chance, and puts it back. */
export function chance<T>(state: GameState, draw: (rng: Rng) => T): T {
  const rng = createRng(state.rng), result = draw(rng);
  state.rng = rng.state;
  return result;
}

const within = (n: number, most: number): number => Math.max(-most, Math.min(most, n));
export function inArena(p: Point): Point {
  const x = (p.x - ARENA.x) / ARENA.across, y = (p.y - ARENA.y) / ARENA.down, far = Math.sqrt(x * x + y * y);
  return far <= 1 ? p : { x: ARENA.x + (x / far) * ARENA.across, y: ARENA.y + (y / far) * ARENA.down };
}

/** Turns towards a place, easing into the curve and out of it. Returns how far off the nose is. */
export function bank(ship: Ship, to: Point, turn: number): number {
  const off = turnBetween(ship.heading, headingOf(to.y - ship.y, to.x - ship.x));
  ship.spin += within(within(off * 0.16, turn) - ship.spin, turn * 0.16);
  ship.heading += ship.spin;
  return Math.abs(off);
}
/** Flies on, faster or slower than usual, and slower in a hard turn. */
export function flyOn(state: GameState, ship: Ship, throttle: number): void {
  const usual = cruise(state, ship), hard = Math.abs(ship.spin) / turnOf(state, ship);
  ship.speed += (usual * throttle * (1 - 0.25 * Math.min(1, hard)) - ship.speed) * 0.07;
  ship.x += cos(ship.heading) * ship.speed * PER_TICK;
  ship.y += sin(ship.heading) * ship.speed * PER_TICK;
}
/** Whoever flies faster turns faster too, or they would only miss by more. */
const turnOf = (state: GameState, ship: Ship): number => WAR[lookOf(ship)].turn * (fitted(ship.parts, 'overdrive') > 0 ? OVERDRIVE.turn : 1) * (ship.side === 'us' ? state.rules.shipSpeed : 1);

/** A ship this long is never flown over. */
const BIG = 40;
/** How far apart two ships look, nose to nose or side to side. The picture is flatter than the ground. */
export const apart = (a: Point, b: Point): number => { const x = a.x - b.x, y = (a.y - b.y) * 0.72; return Math.sqrt(x * x + y * y); };
/** How far apart two ships have to stay, or null when they are both small enough to pass each other. */
export function berthOf(a: Ship, b: Ship): number | null {
  const one = WAR[lookOf(a)].reach, other = WAR[lookOf(b)].reach;
  return Math.max(one, other) < BIG ? null : one + other + 6;
}
/** Where to steer to get somewhere without crossing over a big ship: past the side of it that is nearer. */
function around(colony: Colony, ship: Ship, to: Point, but?: Ship): Point {
  let way = to;
  for (const big of colony.ships) {
    const room = big === ship || big === but ? null : berthOf(ship, big);
    if (room === null) continue;
    const far = distance(ship, big), goal = distance(ship, to), out = { x: (ship.x - big.x) / Math.max(1, far), y: (ship.y - big.y) / Math.max(1, far) };
    if (far < room * 1.15) {
      // Too near already: out, and round it the way its nose points.
      const turn = cos(ship.heading) * -out.y + sin(ship.heading) * out.x >= 0 ? 1 : -1;
      return { x: ship.x + (out.x - out.y * turn * 0.8) * 90, y: ship.y + (out.y + out.x * turn * 0.8) * 90 };
    }
    const ahead = ((big.x - ship.x) * (to.x - ship.x) + (big.y - ship.y) * (to.y - ship.y)) / Math.max(1, goal);
    if (ahead <= 0 || ahead > goal + room || far > room * 2.6) continue;
    const side = ((big.x - ship.x) * (to.y - ship.y) - (big.y - ship.y) * (to.x - ship.x)) / Math.max(1, goal), clear = room * 1.35;
    if (Math.abs(side) >= clear) continue;
    // Off to the side of the big ship that the straight way passes on.
    const turn = side >= 0 ? 1 : -1, x = (to.x - ship.x) / Math.max(1, goal), y = (to.y - ship.y) / Math.max(1, goal);
    way = { x: big.x - y * clear * turn, y: big.y + x * clear * turn };
  }
  return way;
}

/** The model's own measure, in points of the picture. */
const MODEL = 45.25;
/** Where in the picture one of its guns ends, for a ship drawn as the model was photographed. */
export function gunOf(ship: Ship, n: number): Point {
  const { muzzles, scale } = WAR[lookOf(ship)], [ahead, right, up] = muzzles[n % muzzles.length] ?? [0, 0, 0], p = inPicture(ship, ALTITUDE);
  return {
    x: p.x + MODEL * scale * (ahead * cos(ship.heading) - right * sin(ship.heading)),
    y: p.y + MODEL * scale * (0.788 * (ahead * sin(ship.heading) + right * cos(ship.heading)) - 0.616 * up),
  };
}

const defends = (colony: Colony, thing: { readonly side: Ship['side'] }): boolean => thing.side === colony.owner;
/** Everyone in the sky it could fight now. */
export const foesOf = (colony: Colony, thing: { readonly side: Ship['side'] }): Ship[] =>
  colony.ships.filter((other) => defends(colony, other) !== defends(colony, thing) && other.hp > 0 && other.mode !== 'dying' && other.y > FAR);

/** The one the player marked, or whichever is near and not already swarmed. */
function pickFoe(colony: Colony, ship: Ship, foes: readonly Ship[]): Ship | undefined {
  const marked = ship.side === 'us' ? foes.find((foe) => foe.id === colony.focus) : undefined;
  if (marked !== undefined) return marked;
  const cost = (foe: Ship): number => distance(foe, ship) + 80 * colony.ships.filter((s) => s !== ship && s.foe === foe.id && s.side === ship.side).length + (foe.id === ship.foe ? -60 : 0);
  return [...foes].sort((a, b) => cost(a) - cost(b))[0];
}

/** Flies out to one side, so that the next attack is a wide curve and not a spin on the spot. */
function breakOff(state: GameState, ship: Ship): void {
  chance(state, (rng) => {
    const side = rng.next() < 0.5 ? -1 : 1, angle = ship.heading + side * (0.6 + rng.next() * 0.8), far = 130 + rng.next() * 90;
    ship.way = inArena({ x: ship.x + cos(angle) * far, y: ship.y + sin(angle) * far });
  });
  ship.mode = 'away';
  ship.coast = 80;
}

/** After a pass at a big ship: round it, out of its reach, to come in again from another side. */
function goRound(ship: Ship, big: Ship, room: number): void {
  const out = headingOf(ship.y - big.y, ship.x - big.x), side = turnBetween(out, ship.heading) >= 0 ? 1 : -1, far = room * 1.75;
  ship.way = inArena({ x: big.x + cos(out + side * 1.15) * far, y: big.y + sin(out + side * 1.15) * far });
  ship.mode = 'away';
  ship.coast = 100;
}

/** One hit on a ship. A shield part takes it first. */
export function harm(state: GameState, colony: Colony, ship: Ship, damage: number, from: Point, events: GameEvent[], by: 'gun' | 'rocket' | 'ram' = 'gun'): void {
  if (ship.mode === 'dying' || ship.hp <= 0) return;
  const { rock } = colony, here = inPicture(ship, ALTITUDE);
  if (ship.shield > 0) {
    ship.shield = Math.max(0, ship.shield - damage);
    ship.rest = SHIELD_PART.rest;
    events.push({ type: 'rippled', rock, ship: ship.id, at: from });
    return;
  }
  ship.hp -= ship.hull === 'contempt' ? damage * (by === 'ram' ? RAM.dents * scratch(state, ship) : armourOf(state, ship, by)) : damage;
  if (ship.hp > 0) { events.push({ type: 'shipHit', rock, ship: ship.id, at: here }); return; }
  // It keeps a last bit of hull until it has fallen apart, or it would be cleared away with the small wrecks.
  if (ship.hull === 'contempt') { ship.mode = 'dying'; ship.hp = 1; ship.coast = 90; events.push({ type: 'shipHit', rock, ship: ship.id, at: here }); return; }
  events.push({ type: 'shipDown', rock, ship: ship.id, at: here });
  if (ship.side !== 'us') salvage(state, colony, ship.id, here, events);
}

function shoot(state: GameState, colony: Colony, ship: Ship, foe: Ship, events: GameEvent[]): void {
  const stats = WAR[lookOf(ship)], guns = fitted(ship.parts, 'gun');
  ship.cool = Math.max(2, Math.round(stats.every / (1 + GUN_ADDS * guns)));
  const from = gunOf(ship, Math.floor(state.tick / ship.cool)), life = Math.max(3, Math.round(distance(from, inPicture(foe, ALTITUDE)) / ROUND)), late = foe.speed * PER_TICK * life;
  const to = inPicture({ x: foe.x + cos(foe.heading) * late, y: foe.y + sin(foe.heading) * late }, ALTITUDE);
  chance(state, (rng) => {
    const hits = rng.next() < WAR[lookOf(foe)].hit, wide = (rng.next() - 0.5) * (hits ? 14 : 60), on = hits ? 1 : 1.5;
    colony.shots.push({
      side: ship.side, kind: 'ship', sky: true, damage: stats.damage * (guns > 0 ? 1 : scratch(state, foe)), from, target: hits ? foe.id : NOBODY, life: Math.round(life * on), age: 0,
      to: { x: from.x + (to.x - from.x) * on + wide, y: from.y + (to.y - from.y) * on + wide * 0.4 },
    });
  });
  events.push({ type: 'fired', rock: colony.rock, side: ship.side, at: from, building: null });
}

/** Swings onto a ship, fires on the way in, and breaks off before it touches. A drill does not break off. */
function hunt(state: GameState, colony: Colony, ship: Ship, foe: Ship, events: GameEvent[]): number {
  const stats = WAR[lookOf(ship)], prey = WAR[lookOf(foe)], drills = fitted(ship.parts, 'ram'), room = berthOf(ship, foe);
  if (ship.mode !== 'attack' || ship.foe !== foe.id) { ship.mode = 'attack'; ship.foe = foe.id; ship.coast = PATIENCE; }
  const off = bank(ship, around(colony, ship, { x: foe.x + cos(foe.heading) * foe.speed * 0.3, y: foe.y + sin(foe.heading) * foe.speed * 0.3 }, foe), turnOf(state, ship)), far = distance(ship, foe);
  // A big ship is in range as soon as its hull is.
  if (off < stats.aim && far < stats.range + (room === null ? 0 : prey.reach) && ship.cool === 0) shoot(state, colony, ship, foe, events);
  ship.coast -= 1;
  if (drills > 0 && far < prey.size + 6) {
    harm(state, colony, foe, RAM.damage * drills, inPicture(ship, ALTITUDE), events, 'ram');
    events.push({ type: 'rammed', rock: colony.rock, at: inPicture({ x: (ship.x + foe.x) / 2, y: (ship.y + foe.y) / 2 }, ALTITUDE) });
    harm(state, colony, ship, RAM.hurts, inPicture(foe, ALTITUDE), events);
    breakOff(state, ship);
  } else if (drills === 0 && room !== null && (ship.coast <= 0 || apart(ship, foe) < Math.max(stats.pass, room) * 1.25)) goRound(ship, foe, room);
  else if (ship.coast <= 0 || (drills === 0 && far < stats.pass + prey.size * 0.6)) breakOff(state, ship);
  return drills > 0 && off < 0.4 ? 1.35 : 1;
}

/** One pass over a building for each volley, and then home. */
function bomb(state: GameState, colony: Colony, ship: Ship, events: GameEvent[]): void {
  const stats = WAR[lookOf(ship)], marked = ship.side === 'us' ? colony.buildings.find((b) => b.id === colony.focus)?.cell : undefined;
  if (ship.volleys <= 0) { ship.mode = 'leave'; return; }
  if (marked !== undefined) ship.target = marked;
  else if (ship.target === null || at(colony, ship.target) === undefined) ship.target = pickTarget(state, colony, new Set(colony.ships.map((s) => s.target)));
  if (ship.target === null) { ship.mode = 'leave'; return; }
  ship.mode = 'attack';
  const goal = ground(ship.target), off = bank(ship, around(colony, ship, goal), turnOf(state, ship)), far = distance(ship, goal);
  if (off < stats.aim && far < stats.range) {
    const from = gunOf(ship, ship.volleys);
    colony.shots.push({ side: ship.side, kind: 'ship', sky: false, damage: 1, from, to: inPicture(goal, 14), target: ship.target, life: 10, age: 0 });
    events.push({ type: 'fired', rock: colony.rock, side: ship.side, at: from, building: null });
    ship.volleys -= 1;
    ship.target = null;
    breakOff(state, ship);
  } else if (far < 60) breakOff(state, ship);
}

/** An arrowhead behind the first ship, which leads it round the rock at the pace of the slowest. */
function formUp(state: GameState, colony: Colony, ship: Ship): number {
  const wing = colony.ships.filter((s) => s.side === ship.side && s.mode !== 'leave'), place = wing.indexOf(ship), leader = wing[0] ?? ship;
  const pace = Math.min(...wing.map((s) => cruise(state, s))) / cruise(state, ship);
  const wide = wing.some((s) => WAR[lookOf(s)].reach >= BIG) ? 96 : 44;
  if (ship === leader) {
    const angle = state.tick / 75;
    bank(ship, { x: cos(angle) * 125, y: -130 + sin(angle) * 120 }, turnOf(state, ship));
    return pace * 0.85;
  }
  const row = Math.ceil(place / 2) * wide, side = place % 2 === 0 ? row : -row, ahead = cos(leader.heading), down = sin(leader.heading);
  const slot = { x: leader.x - ahead * row * 0.8 - down * side, y: leader.y - down * row * 0.8 + ahead * side };
  bank(ship, { x: slot.x + ahead * 60, y: slot.y + down * 60 }, turnOf(state, ship));
  return pace * (0.85 + within(((slot.x - ship.x) * ahead + (slot.y - ship.y) * down) / 90, 0.45));
}

/** Raiders share the work: every other one looks after the rest. Our own fight until the sky is clear. */
const escorts = (ship: Ship): boolean => ship.side === 'us' || ship.id % 2 === 1;

function pilot(state: GameState, colony: Colony, ship: Ship, events: GameEvent[]): void {
  const foes = foesOf(colony, ship), home = defends(colony, ship);
  let throttle = 1;
  ship.cool = Math.max(0, ship.cool - 1);
  if (ship.rest > 0) { ship.rest -= 1; if (ship.rest === 0) ship.shield = fitted(ship.parts, 'shield') * SHIELD_PART.takes; }
  if (ship.mode === 'leave') {
    // Ours come and go below, theirs above.
    bank(ship, { x: ship.x * 1.1, y: ship.side === 'us' ? 1400 : -1400 }, turnOf(state, ship));
    throttle = 1.25;
  } else if (ship.mode === 'away') {
    ship.coast -= 1;
    bank(ship, around(colony, ship, ship.way), turnOf(state, ship));
    throttle = 1.15;
    if (ship.coast <= 0 || distance(ship, ship.way) < 40) { ship.mode = 'attack'; ship.foe = null; ship.coast = PATIENCE; }
  } else if (home && foes.length === 0 && !colony.ships.some((s) => defends(colony, s) !== home)) {
    if (ship.mode !== 'form') { ship.mode = 'form'; ship.coast = LAP; }
    throttle = formUp(state, colony, ship);
    ship.coast -= 1;
    if (ship.coast <= 0) ship.mode = 'leave';
  } else {
    const foe = home || escorts(ship) ? pickFoe(colony, ship, foes) : undefined;
    if (foe !== undefined && (ship.mode !== 'form' || !home || distance(foe, ship) < BREAK)) throttle = hunt(state, colony, ship, foe, events);
    // Over the court, ours wait for whoever is still coming up.
    else if (home || (ship.side === 'us' && isGuarded(state, colony))) { ship.mode = 'form'; ship.coast = LAP; throttle = formUp(state, colony, ship); }
    else bomb(state, colony, ship, events);
  }
  keepApart(colony, ship);
  flyOn(state, ship, throttle);
}

/** Everybody stays clear of the big ships, and the small ones of one side lean away from each other, so that none hides another. */
function keepApart(colony: Colony, ship: Ship): void {
  for (const other of colony.ships) {
    if (other === ship) continue;
    // Whoever has a drill may touch what it is after.
    const berth = other.id === ship.foe && fitted(ship.parts, 'ram') > 0 ? null : berthOf(ship, other);
    if (berth !== null) {
      // The smaller one gives way.
      const near = Math.max(1, apart(ship, other)), push = Math.min(3.4, Math.max(0, berth * 1.15 - near) * 0.16) * (WAR[lookOf(other)].reach >= WAR[lookOf(ship)].reach ? 1 : 0.15);
      ship.x += ((ship.x - other.x) / near) * push;
      ship.y += ((ship.y - other.y) / near) * push;
      continue;
    }
    const far = other.side !== ship.side ? Infinity : distance(other, ship), room = WAR[lookOf(ship)].size + WAR[lookOf(other)].size;
    if (far >= room || far === 0) continue;
    const push = (1 - far / room) * 1.1;
    ship.x += ((ship.x - other.x) / far) * push;
    ship.y += ((ship.y - other.y) / far) * push;
  }
}

/** Everyone of ours with a rack looses a fan of missiles, one after another. */
export function fireRacks(state: GameState, colony: Colony, events: GameEvent[]): void {
  for (const ship of colony.ships) {
    if (ship.side !== 'us' || ship.racks <= 0 || ship.mode === 'leave' || ship.mode === 'dying') continue;
    const foes = foesOf(colony, ship).sort((a, b) => distance(a, ship) - distance(b, ship)), near = foes.slice(0, 3), marked = foes.find((foe) => foe.id === colony.focus) ?? foes.find((foe) => foe.hull === 'contempt');
    if (foes.length === 0) continue;
    ship.racks -= 1;
    // All at the one that matters, or shared out among those nearby.
    fan(state, colony, ship, fitted(ship.parts, 'rack') * RACK.missiles, (n) => (marked ?? near[n % near.length])?.id ?? null);
    events.push({ type: 'racks', rock: colony.rock, at: inPicture(ship, ALTITUDE) });
  }
}
/** Rockets leave to both sides of the nose, and then curl in on whoever they were given. */
export function fan(state: GameState, colony: Colony, ship: Ship, many: number, foe: (n: number) => number | null): void {
  for (let n = 0; n < many; n += 1) {
    const side = n % 2 === 0 ? 1 : -1, wide = 0.5 + 0.28 * Math.floor(n / 2);
    colony.rockets.push({ id: state.nextId, side: ship.side, foe: foe(n), x: ship.x, y: ship.y, heading: ship.heading + side * wide, speed: 0, age: -4 * n });
    // It waits on the ship until it is let go.
    state.nextId += 1;
  }
}

const ROCKET = { life: 120, turn: 5.2 * PER_TICK, slow: 90, fast: 250 } as const;
function flyRocket(state: GameState, colony: Colony, rocket: Rocket, events: GameEvent[]): boolean {
  rocket.age += 1;
  if (rocket.age <= 0) {
    // Still on its rack, so it goes where the ship goes.
    const near = colony.ships.filter((s) => s.side === rocket.side).sort((a, b) => distance(a, rocket) - distance(b, rocket))[0];
    if (near !== undefined && distance(near, rocket) < 30) { rocket.x = near.x; rocket.y = near.y; }
    if (rocket.age === 0) { rocket.speed = ROCKET.slow; events.push({ type: 'rocket', rock: colony.rock, side: rocket.side, at: inPicture(rocket, ALTITUDE) }); }
    return true;
  }
  let foe = colony.ships.find((s) => s.id === rocket.foe && s.hp > 0 && s.mode !== 'dying');
  foe ??= foesOf(colony, rocket).sort((a, b) => distance(a, rocket) - distance(b, rocket))[0];
  rocket.foe = foe?.id ?? null;
  rocket.speed = Math.min(ROCKET.fast, rocket.speed + 5);
  if (foe !== undefined) {
    const off = turnBetween(rocket.heading, headingOf(foe.y - rocket.y, foe.x - rocket.x)), turn = ROCKET.turn * Math.min(1, rocket.age / 14);
    rocket.heading += within(off, turn);
    if (distance(foe, rocket) < WAR[lookOf(foe)].size * 0.6 + 6) {
      events.push({ type: 'rocketHit', rock: colony.rock, at: inPicture(rocket, ALTITUDE) });
      harm(state, colony, foe, RACK.damage, inPicture(rocket, ALTITUDE), events, 'rocket');
      return false;
    }
  }
  rocket.x += cos(rocket.heading) * rocket.speed * PER_TICK;
  rocket.y += sin(rocket.heading) * rocket.speed * PER_TICK;
  if (rocket.age < ROCKET.life) return true;
  events.push({ type: 'rocketHit', rock: colony.rock, at: inPicture(rocket, ALTITUDE) });
  return false;
}

export function flyWar(state: GameState, colony: Colony, events: GameEvent[]): void {
  for (const ship of [...colony.ships]) {
    if (ship.hull === 'contempt') stepContempt(state, colony, ship, events);
    else if (ship.hp > 0) pilot(state, colony, ship, events);
  }
  colony.rockets = colony.rockets.filter((rocket) => flyRocket(state, colony, rocket, events));
  for (const ship of colony.ships) ship.hp = Math.min(ship.hp, hullOf(state, ship));
}
