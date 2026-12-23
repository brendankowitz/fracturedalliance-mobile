/** Raiders, turrets and rounds in the air. Nothing fires until it is pointing at what it means to hit. */
import { cos, headingOf, sin } from './angle';
import { CELL, FLAT, ground, TAU, touches, turnBetween, distance, type Point } from './board';
import { count, list, one, shape } from './check';
import { costOf, storeSize, stored } from './colony';
import { DAY, ORES, SHIELD, TICKS_PER_SECOND } from './content';
import { createRng } from './rng';
import { at, colonyAt, contractOf, finished, isEnemy, underAttack, type Building, type Colony, type GameState, type Owner, type Rival, type Ship } from './state';
import type { Command, GameEvent, System } from './systems';

/** A raid on its way that the contract did not plan: a demand refused, or a find that went wrong. */
export interface Coming { readonly at: number; readonly rock: number; readonly who: Rival; readonly ships: number; readonly volleys: number }
export interface RaidState {
  /** How many of the contract's own raids have come. */
  sent: number;
  coming: Coming[];
}

export interface RaidCommand { readonly type: 'focus'; readonly rock: number; readonly ship: number }
export type RaidEvent =
  | { readonly type: 'raid' | 'raidOver'; readonly rock: number }
  | { readonly type: 'fired'; readonly rock: number; readonly side: Owner; readonly at: Point; readonly building: number | null }
  | { readonly type: 'hit' | 'destroyed' | 'shielded'; readonly rock: number; readonly cell: number; readonly at: Point }
  | { readonly type: 'shipHit' | 'shipDown'; readonly rock: number; readonly at: Point };

/** How far above its shadow a ship is drawn, and a turret's barrels above the ground. */
export const ALTITUDE = 56;
export const BARREL = { reach: 30, high: 26, apart: 5 } as const;

const PER_TICK = 1 / TICKS_PER_SECOND;
export const TURRET = { range: CELL * 3.1, turn: 4 * PER_TICK, aim: 0.12, every: 8, damage: 1 } as const;
const RAIDER = { speed: 84, turn: 1.7 * PER_TICK, hp: 10, range: 100, aim: 0.16 } as const;
const SCOUT = { speed: 118, turn: 2.4 * PER_TICK, range: 125, aim: 0.3, every: 16, damage: 1 } as const;
const EDGE = 470;
/** How far behind one another raiders arrive, so that a raid is a stream and not one blow. */
const APART = 170;

export const inPicture = (p: Point, high = 0): Point => ({ x: p.x, y: p.y * FLAT - high });
/** The heading whose picture points from one place on screen to another. */
const headingTo = (a: Point, b: Point): number => headingOf((b.y - a.y) / FLAT, b.x - a.x);

function steer(ship: Ship, to: Point, rate: number): number {
  const off = turnBetween(ship.heading, headingOf(to.y - ship.y, to.x - ship.x));
  ship.heading += Math.max(-rate, Math.min(rate, off));
  return Math.abs(off);
}

/** Vaults first, then anything still whole, then what is damaged, and command only when it stands alone. */
function pickTarget(state: GameState, colony: Colony, taken: ReadonlySet<number | null>): number | null {
  const rng = createRng(state.rng), first = colony.owner === 'us' && state.rules.vaultsHidden ? 'habitat' : 'vault';
  const standing = colony.buildings.filter((b) => b.kind !== 'command' && finished(b));
  const open = standing.filter((b) => !b.hurt && !taken.has(b.cell));
  const best = open.filter((b) => b.kind === first);
  const choice = best.length > 0 ? best : open.length > 0 ? open : standing.length > 0 ? standing : colony.buildings;
  const cell = choice[Math.floor(rng.next() * choice.length)]?.cell ?? null;
  state.rng = rng.state;
  return cell;
}

function strike(state: GameState, colony: Colony, cell: number, from: Point, events: GameEvent[]): void {
  const building = at(colony, cell), { rock } = colony, ours = colony.owner === 'us';
  if (building === undefined) return;
  const shield = colony.buildings.find((b) => b.kind === 'shield' && b.on && b.restUntil <= state.tick && (b === building || touches(b.cell, cell)));
  if (shield !== undefined) {
    shield.hits += 1;
    if (shield.hits >= SHIELD.hits) { shield.hits = 0; shield.restUntil = state.tick + SHIELD.restDays * DAY; }
    events.push({ type: 'shielded', rock, cell, at: from });
    return;
  }
  if (!building.hurt && !(ours && state.rules.fragile)) {
    building.hurt = true;
    events.push({ type: 'hit', rock, cell, at: from });
    return;
  }
  colony.buildings = colony.buildings.filter((b) => b !== building);
  events.push({ type: 'destroyed', rock, cell, at: from });
  // Losing Anvil's command loses the contract. What it means on any other rock is for the systems that settle and conquer.
  if (building.kind === 'command' && colony === state.rocks[0]) { state.result = 'lost'; events.push({ type: 'lost' }); return; }
  if (ours && state.rules.insured) state.credits += costOf(state, building.kind);
  for (const ore of ORES) {
    const over = stored(colony) - storeSize(colony);
    if (over > 0) colony.stores[ore] = Math.max(0, colony.stores[ore] - over);
  }
}

/** Ticks until the next raid, or null when there are none to come. */
export function nextRaid(state: GameState): number | null {
  const planned = contractOf(state).raids[state.raid.sent], due = state.raid.coming.map((raid) => raid.at);
  if (planned !== undefined) due.push((planned.day - 1) * DAY);
  return due.length === 0 ? null : Math.min(...due) - state.tick;
}

function launch(state: GameState, colony: Colony, raid: Pick<Coming, 'who' | 'ships' | 'volleys'>, events: GameEvent[]): void {
  const taken = new Set<number | null>();
  for (let n = 0; n < raid.ships; n += 1) {
    const target = pickTarget(state, colony, taken);
    taken.add(target);
    colony.ships.push({
      id: state.nextId, side: raid.who, x: (n - (raid.ships - 1) / 2) * 92, y: -EDGE - n * APART, heading: Math.PI / 2,
      speed: RAIDER.speed, hp: RAIDER.hp, cool: 0, volleys: raid.volleys, mode: 'attack', target, coast: 0,
    });
    state.nextId += 1;
  }
  // Late Fee comes to help.
  colony.ships.push({
    id: state.nextId, side: 'us', x: -330, y: 170, heading: -0.5, speed: SCOUT.speed * state.rules.shipSpeed, hp: 1, cool: 0,
    volleys: 0, mode: 'attack', target: null, coast: 0,
  });
  state.nextId += 1;
  events.push({ type: 'raid', rock: colony.rock });
}

function launchDue(state: GameState, events: GameEvent[]): void {
  const planned = contractOf(state).raids[state.raid.sent];
  if (planned !== undefined && (planned.day - 1) * DAY <= state.tick) {
    state.raid.sent += 1;
    launch(state, state.rocks[0], { ...planned, who: 'kryll' }, events);
  }
  const due = state.raid.coming.filter((raid) => raid.at <= state.tick);
  if (due.length === 0) return;
  state.raid.coming = state.raid.coming.filter((raid) => raid.at > state.tick);
  for (const raid of due) {
    const colony = colonyAt(state, raid.rock);
    if (colony?.owner === 'us') launch(state, colony, raid, events);
  }
}

function flyRaider(state: GameState, colony: Colony, ship: Ship, events: GameEvent[]): void {
  if (ship.mode === 'leave') { steer(ship, { x: ship.x * 1.2, y: -EDGE * 3 }, RAIDER.turn); return; }
  if (ship.mode === 'away') {
    ship.coast -= 1;
    if (ship.coast <= 0) {
      ship.target = pickTarget(state, colony, new Set(colony.ships.map((s) => s.target)));
      ship.mode = 'attack';
    }
    return;
  }
  if (ship.target === null || at(colony, ship.target) === undefined) ship.target = pickTarget(state, colony, new Set());
  if (ship.target === null) { ship.mode = 'leave'; return; }
  const goal = ground(ship.target), off = steer(ship, goal, RAIDER.turn), far = distance(ship, goal);
  if (off < RAIDER.aim && far < RAIDER.range) {
    const nose = inPicture({ x: ship.x + cos(ship.heading) * 30, y: ship.y + sin(ship.heading) * 30 }, ALTITUDE);
    colony.shots.push({ side: ship.side, from: nose, to: inPicture(goal, 14), target: ship.target, life: 10, age: 0 });
    events.push({ type: 'fired', rock: colony.rock, side: ship.side, at: nose, building: null });
    ship.volleys -= 1;
    ship.mode = ship.volleys > 0 ? 'away' : 'leave';
    ship.coast = 55;
  } else if (far < 60) {
    // Too close to bring the nose round, so go out and come in again.
    ship.mode = 'away';
    ship.coast = 45;
  }
}

function flyScout(state: GameState, colony: Colony, ship: Ship, events: GameEvent[]): void {
  const prey = colony.ships.filter((s) => isEnemy(colony, s) && s.y > -EDGE * 0.8)
    .sort((a, b) => distance(a, ship) - distance(b, ship))[0];
  if (prey === undefined) {
    const over = !underAttack(colony);
    if (over) ship.mode = 'leave';
    // Waiting: circle the rock. Going home: straight out to the side.
    steer(ship, over ? { x: -EDGE * 3, y: 300 } : { x: cos(state.tick / 45) * 200, y: sin(state.tick / 45) * 200 }, SCOUT.turn);
    return;
  }
  const off = steer(ship, prey, SCOUT.turn);
  ship.cool = Math.max(0, ship.cool - 1);
  if (off < SCOUT.aim && distance(ship, prey) < SCOUT.range && ship.cool === 0) {
    ship.cool = SCOUT.every;
    const nose = inPicture({ x: ship.x + cos(ship.heading) * 24, y: ship.y + sin(ship.heading) * 24 }, ALTITUDE);
    colony.shots.push({ side: ship.side, from: nose, to: inPicture(prey, ALTITUDE), target: prey.id, life: 5, age: 0 });
    events.push({ type: 'fired', rock: colony.rock, side: ship.side, at: nose, building: null });
  }
}

/** Where a turret's round leaves: the tip of one barrel, then the other. */
export function muzzle(turret: Building, left: boolean): Point {
  const base = inPicture(ground(turret.cell), BARREL.high), side = left ? BARREL.apart : -BARREL.apart;
  return {
    x: base.x + cos(turret.aim) * BARREL.reach - sin(turret.aim) * side,
    y: base.y + (sin(turret.aim) * BARREL.reach + cos(turret.aim) * side) * FLAT,
  };
}

function runTurret(state: GameState, colony: Colony, turret: Building, events: GameEvent[]): void {
  turret.cool = Math.max(0, turret.cool - (colony.alert ? 2 : 1));
  if (!turret.on || (colony.owner === 'us' && state.rules.turretsNeedAlert && !colony.alert)) return;
  const here = ground(turret.cell);
  const near = colony.ships.filter((s) => isEnemy(colony, s) && distance(s, here) < TURRET.range)
    .sort((a, b) => distance(a, here) - distance(b, here));
  const target = near.find((s) => s.id === colony.focus) ?? near[0];
  if (target === undefined) return;
  const off = turnBetween(turret.aim, headingTo(inPicture(here, BARREL.high), inPicture(target, ALTITUDE)));
  turret.aim = (turret.aim + Math.max(-TURRET.turn, Math.min(TURRET.turn, off)) + TAU) % TAU;
  if (Math.abs(off) > TURRET.aim || turret.cool > 0) return;
  turret.cool = TURRET.every;
  turret.hits = 1 - turret.hits;
  const from = muzzle(turret, turret.hits === 1);
  colony.shots.push({ side: colony.owner, from, to: inPicture(target, ALTITUDE), target: target.id, life: 4, age: 0 });
  events.push({ type: 'fired', rock: colony.rock, side: colony.owner, at: from, building: turret.id });
}

function land(state: GameState, colony: Colony, events: GameEvent[]): void {
  for (const shot of colony.shots) {
    shot.age += 1;
    if (shot.age < shot.life) continue;
    if (shot.side !== colony.owner) { strike(state, colony, shot.target, shot.from, events); continue; }
    const ship = colony.ships.find((s) => s.id === shot.target);
    if (ship === undefined) continue;
    ship.hp -= TURRET.damage;
    const where = inPicture(ship, ALTITUDE);
    events.push({ type: ship.hp <= 0 ? 'shipDown' : 'shipHit', rock: colony.rock, at: where });
  }
  colony.shots = colony.shots.filter((s) => s.age < s.life);
}

export function stepRaid(state: GameState, colony: Colony, events: GameEvent[]): void {
  if (colony.ships.length === 0 && colony.shots.length === 0) return;
  const before = underAttack(colony);
  for (const ship of colony.ships) {
    if (isEnemy(colony, ship)) flyRaider(state, colony, ship, events); else flyScout(state, colony, ship, events);
    ship.x += cos(ship.heading) * ship.speed * PER_TICK;
    ship.y += sin(ship.heading) * ship.speed * PER_TICK;
  }
  for (const b of colony.buildings) if (b.kind === 'turret') runTurret(state, colony, b, events);
  land(state, colony, events);
  colony.ships = colony.ships.filter((s) => s.hp > 0 && !(s.mode === 'leave' && (s.y < -EDGE - 60 || Math.abs(s.x) > EDGE)));
  if (before && !underAttack(colony)) {
    colony.focus = null;
    events.push({ type: 'raidOver', rock: colony.rock });
  }
}

export const raid: System = {
  slice: {
    name: 'raid',
    whole: shape<RaidState>({ sent: count, coming: list(shape<Coming>({ at: count, rock: count, who: one('kryll', 'hollum', 'grund'), ships: count, volleys: count })) }),
  },
  start(state) { state.raid = { sent: 0, coming: [] }; },
  apply(state, command: Command, events) {
    if (command.type === 'focus') {
      const colony = colonyAt(state, command.rock);
      if (colony !== undefined) colony.focus = colony.focus === command.ship ? null : command.ship;
      return true;
    }
    if (command.type !== 'effect' || !('raid' in command.effect)) return false;
    // Never without warning.
    state.raid.coming.push({ at: state.tick + Math.ceil(state.rules.raidWarningDays * DAY), rock: command.rock, volleys: 2, ...command.effect.raid });
    events.push(command);
    return true;
  },
  step(state, events) {
    launchDue(state, events);
    for (const colony of state.rocks) stepRaid(state, colony, events);
  },
};
