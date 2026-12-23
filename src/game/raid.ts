/** Raiders, turrets and rounds in the air. Nothing fires until it is pointing at what it means to hit. */
import { CELL, FLAT, ground, TAU, touches, turnBetween, distance, type Point } from './board';
import { DAY, ORES, SHIELD, TICKS_PER_SECOND } from './content';
import { createRng } from './rng';
import { at, contractOf, finished, type Building, type GameEvent, type GameState, type Ship } from './state';
import { nextRaid, storeSize, stored } from './colony';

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
const headingTo = (a: Point, b: Point): number => Math.atan2((b.y - a.y) / FLAT, b.x - a.x);

function steer(ship: Ship, to: Point, rate: number): number {
  const off = turnBetween(ship.heading, Math.atan2(to.y - ship.y, to.x - ship.x));
  ship.heading += Math.max(-rate, Math.min(rate, off));
  return Math.abs(off);
}

/** Vaults first, then anything still whole, then what is damaged, and command only when it stands alone. */
function pickTarget(state: GameState, taken: ReadonlySet<number | null>): number | null {
  const rng = createRng(state.rng);
  const standing = state.buildings.filter((b) => b.kind !== 'command' && finished(b));
  const open = standing.filter((b) => !b.hurt && !taken.has(b.cell));
  const vaults = open.filter((b) => b.kind === 'vault');
  const list = vaults.length > 0 ? vaults : open.length > 0 ? open : standing.length > 0 ? standing : state.buildings;
  const cell = list[Math.floor(rng.next() * list.length)]?.cell ?? null;
  state.rng = rng.state;
  return cell;
}

function strike(state: GameState, cell: number, from: Point, events: GameEvent[]): void {
  const building = at(state, cell);
  if (building === undefined) return;
  const shield = state.buildings.find((b) => b.kind === 'shield' && b.on && b.restUntil <= state.tick && (b === building || touches(b.cell, cell)));
  if (shield !== undefined) {
    shield.hits += 1;
    if (shield.hits >= SHIELD.hits) { shield.hits = 0; shield.restUntil = state.tick + SHIELD.restDays * DAY; }
    events.push({ type: 'shielded', cell, at: from });
    return;
  }
  if (!building.hurt) {
    building.hurt = true;
    events.push({ type: 'hit', cell, at: from });
    return;
  }
  state.buildings = state.buildings.filter((b) => b !== building);
  events.push({ type: 'destroyed', cell, at: from });
  if (building.kind === 'command') { state.result = 'lost'; events.push({ type: 'lost' }); return; }
  for (const ore of ORES) {
    const over = stored(state) - storeSize(state);
    if (over > 0) state.stores[ore] = Math.max(0, state.stores[ore] - over);
  }
}

function launchRaid(state: GameState, events: GameEvent[]): void {
  const raid = contractOf(state).raids[state.raids];
  if (raid === undefined) return;
  state.raids += 1;
  const taken = new Set<number | null>();
  for (let n = 0; n < raid.ships; n += 1) {
    const target = pickTarget(state, taken);
    taken.add(target);
    state.ships.push({
      id: state.nextId, side: 'kryll', x: (n - (raid.ships - 1) / 2) * 92, y: -EDGE - n * APART, heading: Math.PI / 2,
      speed: RAIDER.speed, hp: RAIDER.hp, cool: 0, volleys: raid.volleys, mode: 'attack', target, coast: 0,
    });
    state.nextId += 1;
  }
  state.ships.push({
    id: state.nextId, side: 'ours', x: -330, y: 170, heading: -0.5, speed: SCOUT.speed, hp: 1, cool: 0,
    volleys: 0, mode: 'attack', target: null, coast: 0,
  });
  state.nextId += 1;
  events.push({ type: 'raid' });
}

function flyRaider(state: GameState, ship: Ship, events: GameEvent[]): void {
  if (ship.mode === 'leave') { steer(ship, { x: ship.x * 1.2, y: -EDGE * 3 }, RAIDER.turn); return; }
  if (ship.mode === 'away') {
    ship.coast -= 1;
    if (ship.coast <= 0) {
      ship.target = pickTarget(state, new Set(state.ships.map((s) => s.target)));
      ship.mode = 'attack';
    }
    return;
  }
  if (ship.target === null || at(state, ship.target) === undefined) ship.target = pickTarget(state, new Set());
  if (ship.target === null) { ship.mode = 'leave'; return; }
  const goal = ground(ship.target), off = steer(ship, goal, RAIDER.turn), far = distance(ship, goal);
  if (off < RAIDER.aim && far < RAIDER.range) {
    const nose = inPicture({ x: ship.x + Math.cos(ship.heading) * 30, y: ship.y + Math.sin(ship.heading) * 30 }, ALTITUDE);
    state.shots.push({ side: 'kryll', from: nose, to: inPicture(goal, 14), target: ship.target, life: 10, age: 0 });
    events.push({ type: 'fired', side: 'kryll', at: nose, building: null });
    ship.volleys -= 1;
    ship.mode = ship.volleys > 0 ? 'away' : 'leave';
    ship.coast = 55;
  } else if (far < 60) {
    // Too close to bring the nose round, so go out and come in again.
    ship.mode = 'away';
    ship.coast = 45;
  }
}

function flyScout(state: GameState, ship: Ship, events: GameEvent[]): void {
  const prey = state.ships.filter((s) => s.side === 'kryll' && s.y > -EDGE * 0.8)
    .sort((a, b) => distance(a, ship) - distance(b, ship))[0];
  if (prey === undefined) {
    const over = !state.ships.some((s) => s.side === 'kryll');
    if (over) ship.mode = 'leave';
    // Waiting: circle the rock. Going home: straight out to the side.
    steer(ship, over ? { x: -EDGE * 3, y: 300 } : { x: Math.cos(state.tick / 45) * 200, y: Math.sin(state.tick / 45) * 200 }, SCOUT.turn);
    return;
  }
  const off = steer(ship, prey, SCOUT.turn);
  ship.cool = Math.max(0, ship.cool - 1);
  if (off < SCOUT.aim && distance(ship, prey) < SCOUT.range && ship.cool === 0) {
    ship.cool = SCOUT.every;
    const nose = inPicture({ x: ship.x + Math.cos(ship.heading) * 24, y: ship.y + Math.sin(ship.heading) * 24 }, ALTITUDE);
    state.shots.push({ side: 'ours', from: nose, to: inPicture(prey, ALTITUDE), target: prey.id, life: 5, age: 0 });
    events.push({ type: 'fired', side: 'ours', at: nose, building: null });
  }
}

/** Where a turret's round leaves: the tip of one barrel, then the other. */
export function muzzle(turret: Building, left: boolean): Point {
  const base = inPicture(ground(turret.cell), BARREL.high), side = left ? BARREL.apart : -BARREL.apart;
  return {
    x: base.x + Math.cos(turret.aim) * BARREL.reach - Math.sin(turret.aim) * side,
    y: base.y + (Math.sin(turret.aim) * BARREL.reach + Math.cos(turret.aim) * side) * FLAT,
  };
}

function runTurret(state: GameState, turret: Building, events: GameEvent[]): void {
  turret.cool = Math.max(0, turret.cool - (state.alert ? 2 : 1));
  if (!turret.on) return;
  const here = ground(turret.cell);
  const near = state.ships.filter((s) => s.side === 'kryll' && distance(s, here) < TURRET.range)
    .sort((a, b) => distance(a, here) - distance(b, here));
  const target = near.find((s) => s.id === state.focus) ?? near[0];
  if (target === undefined) return;
  const off = turnBetween(turret.aim, headingTo(inPicture(here, BARREL.high), inPicture(target, ALTITUDE)));
  turret.aim = (turret.aim + Math.max(-TURRET.turn, Math.min(TURRET.turn, off)) + TAU) % TAU;
  if (Math.abs(off) > TURRET.aim || turret.cool > 0) return;
  turret.cool = TURRET.every;
  turret.hits = 1 - turret.hits;
  const from = muzzle(turret, turret.hits === 1);
  state.shots.push({ side: 'ours', from, to: inPicture(target, ALTITUDE), target: target.id, life: 4, age: 0 });
  events.push({ type: 'fired', side: 'ours', at: from, building: turret.id });
}

function land(state: GameState, events: GameEvent[]): void {
  for (const shot of state.shots) {
    shot.age += 1;
    if (shot.age < shot.life) continue;
    if (shot.side === 'kryll') { strike(state, shot.target, shot.from, events); continue; }
    const ship = state.ships.find((s) => s.id === shot.target);
    if (ship === undefined) continue;
    ship.hp -= TURRET.damage;
    const where = inPicture(ship, ALTITUDE);
    events.push({ type: ship.hp <= 0 ? 'shipDown' : 'shipHit', at: where });
  }
  state.shots = state.shots.filter((s) => s.age < s.life);
}

export function stepRaid(state: GameState, events: GameEvent[]): void {
  const due = nextRaid(state);
  if (due !== null && due <= 0) launchRaid(state, events);
  if (state.ships.length === 0 && state.shots.length === 0) return;

  const before = state.ships.some((s) => s.side === 'kryll');
  for (const ship of state.ships) {
    if (ship.side === 'kryll') flyRaider(state, ship, events); else flyScout(state, ship, events);
    ship.x += Math.cos(ship.heading) * ship.speed * PER_TICK;
    ship.y += Math.sin(ship.heading) * ship.speed * PER_TICK;
  }
  for (const b of state.buildings) if (b.kind === 'turret') runTurret(state, b, events);
  land(state, events);
  state.ships = state.ships.filter((s) => s.hp > 0 && !(s.mode === 'leave' && (s.y < -EDGE - 60 || Math.abs(s.x) > EDGE)));
  if (before && !state.ships.some((s) => s.side === 'kryll')) {
    state.focus = null;
    events.push({ type: 'raidOver' });
  }
}
