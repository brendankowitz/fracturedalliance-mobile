/** Raiders, turrets and rounds in the air. Nothing fires until it is pointing at what it means to hit. */
import { cos, headingOf, sin } from './angle';
import { CELL, FLAT, ground, TAU, touches, turnBetween, distance, type Point } from './board';
import { count, list, one, shape } from './check';
import { costOf, salvage, storeSize, stored } from './colony';
import { DAY, ORES, SHIELD, TICKS_PER_SECOND } from './content';
import type { Warhead } from './barrage';
import { bringContempt } from './contempt';
import { scramble } from './fleet';
import { HULLS, newShip, newWarship, type Hull } from './hulls';
import { sendOff } from './journeys';
import { missesUs } from './move';
import { ANNOUNCED_DAYS, apart } from './relations';
import { createRng } from './rng';
import { STANDARD } from './rules';
import { walled } from './sides';
import { at, colonyAt, contractOf, finished, isEnemy, underAttack, type Building, type Colony, type GameState, type Owner, type Ship, type Side } from './state';
import type { Command, GameEvent, System } from './systems';
import { flyWar, harm } from './war';

/** A raid that has yet to set off. All raids but the contract's own go through here, whoever wants them. */
export interface Coming {
  readonly who: Raider;
  readonly rock: number;
  readonly ships: number;
  /** How many buildings each ship fires on before it goes home. */
  readonly volleys: number;
  /** The tick it arrives. */
  readonly due: number;
}
export type Raider = Exclude<Side, 'us'>;
export interface RaidState {
  /** How many of the contract's own raids have come. */
  sent: number;
  coming: Coming[];
}
/** What a raid on the way carries, and the check for it in a save. */
export interface RaidLoad { readonly ships: number; readonly volleys: number; /** It is the gunship, and not a raid. */ readonly contempt?: boolean }
export const raidLoad = shape<RaidLoad>({ ships: count, volleys: count, contempt: one(undefined, true, false) });

export interface RaidCommand { readonly type: 'focus'; readonly rock: number; readonly ship: number }
export type RaidEvent =
  | { readonly type: 'raid' | 'raidOver'; readonly rock: number }
  /** A rock other than Anvil has lost its command centre. */
  | { readonly type: 'fallen'; readonly rock: number; readonly owner: Owner }
  | { readonly type: 'fired'; readonly rock: number; readonly side: Side; readonly at: Point; readonly building: number | null }
  | { readonly type: 'hit' | 'destroyed' | 'shielded'; readonly rock: number; readonly cell: number; readonly at: Point }
  | { readonly type: 'shipHit' | 'shipDown'; readonly rock: number; readonly ship: number; readonly at: Point }
  | { readonly type: 'missileDown'; readonly rock: number; readonly at: Point };

/** How far above its shadow a ship is drawn, and a turret's barrels above the ground. */
export const ALTITUDE = 56;
export const BARREL = { reach: 30, high: 26, apart: 5 } as const;

const PER_TICK = 1 / TICKS_PER_SECOND;
export const TURRET = { range: CELL * 3.1, turn: 4 * PER_TICK, aim: 0.12, every: 8, damage: 1 } as const;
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
export function pickTarget(state: GameState, colony: Colony, taken: ReadonlySet<number | null>): number | null {
  // Where a command has to be broken, ours have been told to go for nothing else.
  if (colony.owner !== 'us' && contractOf(state).sides !== undefined) return colony.buildings.find(({ kind }) => kind === 'command')?.cell ?? null;
  const rng = createRng(state.rng), first = colony.owner === 'us' && state.rules.vaultsHidden ? 'habitat' : 'vault';
  const standing = colony.buildings.filter((b) => b.kind !== 'command' && finished(b));
  const open = standing.filter((b) => !b.hurt && !taken.has(b.cell));
  const best = open.filter((b) => b.kind === first);
  const choice = best.length > 0 ? best : open.length > 0 ? open : standing.length > 0 ? standing : colony.buildings;
  const cell = choice[Math.floor(rng.next() * choice.length)]?.cell ?? null;
  state.rng = rng.state;
  return cell;
}

/** One hit on whatever stands in a cell. `from` is where it came from in the picture. `pierce` goes through shields. */
export function strike(state: GameState, colony: Colony, cell: number, from: Point, events: GameEvent[], { pierce = false } = {}): void {
  const building = at(colony, cell), { rock } = colony, ours = colony.owner === 'us';
  if (building === undefined) return;
  const shield = pierce ? undefined : colony.buildings.find((b) => b.kind === 'shield' && b.on && b.restUntil <= state.tick && (b === building || touches(b.cell, cell)));
  if (shield !== undefined) {
    shield.hits += 1;
    if (shield.hits >= SHIELD.hits) { shield.hits = 0; shield.restUntil = state.tick + SHIELD.restDays * DAY; }
    events.push({ type: 'shielded', rock, cell, at: from });
    return;
  }
  if (building.kind === 'command' && (colony.owner === 'hollum' || colony.owner === 'grund') && walled(state, colony.owner, events)) {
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
  if (building.kind === 'command') {
    // Losing Anvil's loses the contract.
    if (colony === state.rocks[0]) { state.result = 'lost'; events.push({ type: 'lost' }); return; }
    events.push({ type: 'fallen', rock, owner: colony.owner });
  }
  if (ours && building.gift !== true) state.credits += costOf(state, building.kind) * state.rules.payback;
  for (const ore of ORES) {
    const over = stored(colony) - storeSize(colony);
    if (over > 0) colony.stores[ore] = Math.max(0, colony.stores[ore] - over);
  }
}

/** Ticks until the next raid that finds a rock of ours, or null when there are none to come. */
export function nextRaid(state: GameState): number | null {
  const planned = contractOf(state).raids[state.raid.sent], ours = (rock: number): boolean => colonyAt(state, rock)?.owner === 'us';
  const due = [...state.raid.coming.filter(({ who, rock }) => ours(rock) && !silent(state, who)), ...state.belt.journeys.filter(({ id, kind, to }) => kind === 'raid' && ours(to) && !missesUs(state, id))].map((raid) => raid.due);
  if (planned !== undefined && !silent(state, 'kryll')) due.push((planned.day - 1) * DAY);
  return due.length === 0 ? null : Math.min(...due) - state.tick;
}

/** Ticks between seeing an attack on its way and feeling it. Nothing that attacks us may be `due` sooner, missiles included. */
export const warning = (state: GameState): number => Math.ceil(state.rules.raidWarningDays * DAY);

/** Plans a raid by anyone on any rock. Whatever hides it from us never brings it sooner. */
export function planRaid(state: GameState, { due = 0, volleys = 2, ...raid }: Omit<Coming, 'due' | 'volleys'> & Partial<Coming>, events: GameEvent[]): void {
  state.raid.coming.push({ ...raid, volleys, due: Math.max(due, state.tick + Math.ceil(Math.max(STANDARD.raidWarningDays, state.rules.raidWarningDays) * DAY)) });
  setOff(state, events);
}

/** Whether somebody has a rock on the map, and all they have is broken. Nobody is left there to send a ship. */
const silent = ({ belt: { map } }: GameState, who: Side): boolean => { const homes = map.filter(({ owner }) => owner === who); return homes.length > 0 && homes.every(({ broken }) => broken); };
/** Puts every raid that is near enough on the map, for all to see. A contract without a map has only the countdown. */
function setOff(state: GameState, events: GameEvent[]): void {
  const { belt: { map }, raid, tick } = state;
  if (map.length === 0) return;
  raid.coming = raid.coming.filter(({ who }) => !silent(state, who));
  const near = raid.coming.filter(({ due }) => due - tick <= warning(state));
  if (near.length === 0) return;
  raid.coming = raid.coming.filter((other) => !near.includes(other));
  for (const { who, rock, ships, volleys, due } of near) {
    sendOff(state, { kind: 'raid', side: who, from: map.find(({ owner, broken }) => owner === who && !broken)?.id ?? null, to: rock, due, load: { ships, volleys } }, events);
  }
}

/** What a turret does to the gunship, as a share. Its belly is all plate, so it takes ships to finish it. */
const BELLY = 0.3;

/** Whether there is a dock or a silo to fight with. The other contracts were released first, and their raiders take no notice of our ships. */
export function isWar(state: GameState): boolean { const { views, buildings } = contractOf(state); return views.includes('fleet') || buildings.includes('silo'); }

/** Brings ships in over a rock to attack it. */
export function launch(state: GameState, colony: Colony, { who, ships, volleys, hull = 'raider' }: { readonly who: Side; readonly ships: number; readonly volleys: number; readonly hull?: Hull }, events: GameEvent[]): void {
  const taken = new Set<number | null>();
  for (let n = 0; n < ships; n += 1) {
    if (isWar(state)) {
      // In pairs, one behind the other.
      colony.ships.push(newWarship(state, who, hull, { x: (n % 2 === 0 ? -1 : 1) * (50 + (n >> 1) * 14), y: -EDGE - (n >> 1) * 120 - (n % 2) * 40, heading: Math.PI / 2 }, { volleys }));
      continue;
    }
    const target = pickTarget(state, colony, taken);
    taken.add(target);
    colony.ships.push(newShip(state, who, hull, { x: (n - (ships - 1) / 2) * 92, y: -EDGE - n * APART, heading: Math.PI / 2 }, volleys, target));
  }
  if (colony.owner === 'us') scramble(state, colony);
  events.push({ type: 'raid', rock: colony.rock });
}

function launchDue(state: GameState, events: GameEvent[]): void {
  const planned = contractOf(state).raids[state.raid.sent], mapped = state.belt.map.length > 0;
  const due = planned === undefined ? Infinity : (planned.day - 1) * DAY;
  if (planned !== undefined && due - (mapped ? warning(state) : 0) <= state.tick) {
    state.raid.sent += 1;
    if (mapped) state.raid.coming.push({ who: 'kryll', rock: 0, ships: planned.ships, volleys: planned.volleys, due });
    else launch(state, state.rocks[0], { ...planned, who: 'kryll' }, events);
  }
  setOff(state, events);
  const arrive = (who: Side, rock: number, load: RaidLoad): void => {
    const colony = colonyAt(state, rock);
    if (colony === undefined || colony.owner === who) return;
    if (load.contempt !== true) { launch(state, colony, { who, ...load }, events); return; }
    bringContempt(state, colony);
    scramble(state, colony);
    events.push({ type: 'raid', rock });
  };
  for (const event of [...events]) if (event.type === 'arrived' && event.journey.kind === 'raid') arrive(event.journey.side, event.journey.to, event.journey.load);
  const here = state.raid.coming.filter((raid) => raid.due <= state.tick);
  if (here.length === 0) return;
  state.raid.coming = state.raid.coming.filter((raid) => raid.due > state.tick);
  for (const raid of here) arrive(raid.who, raid.rock, { ships: raid.ships, volleys: raid.volleys });
}

function flyRaider(state: GameState, colony: Colony, ship: Ship, events: GameEvent[]): void {
  const { turn, aim, range, damage } = HULLS[ship.hull];
  if (ship.mode === 'leave') { steer(ship, { x: ship.x * 1.2, y: -EDGE * 3 }, turn); return; }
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
  const goal = ground(ship.target), off = steer(ship, goal, turn), far = distance(ship, goal);
  if (off < aim && far < range) {
    const nose = inPicture({ x: ship.x + cos(ship.heading) * 30, y: ship.y + sin(ship.heading) * 30 }, ALTITUDE);
    colony.shots.push({ side: ship.side, kind: 'ship', sky: false, damage, from: nose, to: inPicture(goal, 14), target: ship.target, life: 10, age: 0 });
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
  const { turn, aim, range, every, damage } = HULLS[ship.hull];
  const prey = colony.ships.filter((s) => isEnemy(colony, s) && s.y > -EDGE * 0.8)
    .sort((a, b) => distance(a, ship) - distance(b, ship))[0];
  if (prey === undefined) {
    const over = !underAttack(colony);
    if (over) ship.mode = 'leave';
    // Waiting: circle the rock. Going home: straight out to the side.
    steer(ship, over ? { x: -EDGE * 3, y: 300 } : { x: cos(state.tick / 45) * 200, y: sin(state.tick / 45) * 200 }, turn);
    return;
  }
  const off = steer(ship, prey, turn);
  ship.cool = Math.max(0, ship.cool - 1);
  if (off < aim && distance(ship, prey) < range && ship.cool === 0) {
    ship.cool = every;
    const nose = inPicture({ x: ship.x + cos(ship.heading) * 24, y: ship.y + sin(ship.heading) * 24 }, ALTITUDE);
    colony.shots.push({ side: ship.side, kind: 'ship', sky: true, damage, from: nose, to: inPicture(prey, ALTITUDE), target: prey.id, life: 5, age: 0 });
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

/** Whatever a turret of this rock may shoot at: enemy ships, and missiles on their way down. */
export const targetsOver = (colony: Colony): (Point & { readonly id: number; readonly high: number; readonly warhead?: Warhead })[] => [
  ...colony.ships.filter((s) => isEnemy(colony, s)).map(({ id, x, y }) => ({ id, x, y, high: ALTITUDE })),
  ...colony.missiles.filter((m) => isEnemy(colony, m) && m.age > 0),
];

function runTurret(state: GameState, colony: Colony, turret: Building, events: GameEvent[]): void {
  turret.cool = Math.max(0, turret.cool - (colony.alert ? 2 : 1));
  // An agent can put a turret to sleep for a while.
  if (!turret.on || turret.restUntil > state.tick || (colony.owner === 'us' && state.rules.turretsNeedAlert && !colony.alert)) return;
  const here = ground(turret.cell);
  const near = targetsOver(colony).filter((s) => distance(s, here) < TURRET.range)
    .sort((a, b) => distance(a, here) - distance(b, here));
  const target = near.find((s) => s.id === colony.focus) ?? near.find((s) => 'warhead' in s && s.warhead === 'decoy') ?? near[0];
  if (target === undefined) return;
  const off = turnBetween(turret.aim, headingTo(inPicture(here, BARREL.high), inPicture(target, target.high)));
  turret.aim = (turret.aim + Math.max(-TURRET.turn, Math.min(TURRET.turn, off)) + TAU) % TAU;
  if (Math.abs(off) > TURRET.aim || turret.cool > 0) return;
  turret.cool = TURRET.every;
  turret.hits = 1 - turret.hits;
  const from = muzzle(turret, turret.hits === 1);
  colony.shots.push({ side: colony.owner, kind: 'turret', sky: true, damage: TURRET.damage, from, to: inPicture(target, target.high), target: target.id, life: 4, age: 0 });
  events.push({ type: 'fired', rock: colony.rock, side: colony.owner, at: from, building: turret.id });
}

function land(state: GameState, colony: Colony, events: GameEvent[]): void {
  for (const shot of colony.shots) {
    shot.age += 1;
    if (shot.age < shot.life) continue;
    if (!shot.sky) { strike(state, colony, shot.target, shot.from, events); continue; }
    const ship = colony.ships.find((s) => s.id === shot.target), missile = colony.missiles.find((m) => m.id === shot.target);
    if (ship !== undefined && isWar(state)) harm(state, colony, ship, shot.damage * (shot.kind === 'turret' && ship.hull === 'contempt' ? BELLY : 1), shot.from, events);
    else if (ship !== undefined) {
      ship.hp -= shot.damage;
      events.push({ type: ship.hp <= 0 ? 'shipDown' : 'shipHit', rock: colony.rock, ship: ship.id, at: inPicture(ship, ALTITUDE) });
      if (ship.hp <= 0 && ship.hp + shot.damage > 0 && isEnemy(colony, ship)) salvage(state, colony, ship.id, inPicture(ship, ALTITUDE), events);
    } else if (missile !== undefined) {
      missile.hp -= shot.damage;
      if (missile.hp > 0) continue;
      colony.missiles = colony.missiles.filter((m) => m !== missile);
      events.push({ type: 'missileDown', rock: colony.rock, at: inPicture(missile, missile.high) });
    }
  }
  colony.shots = colony.shots.filter((s) => s.age < s.life);
}

export function stepRaid(state: GameState, colony: Colony, events: GameEvent[]): void {
  if (colony.ships.length === 0 && colony.shots.length === 0 && colony.missiles.length === 0 && colony.rockets.length === 0) return;
  const before = underAttack(colony);
  if (isWar(state)) flyWar(state, colony, events);
  else for (const ship of colony.ships) {
    if (isEnemy(colony, ship)) flyRaider(state, colony, ship, events); else flyScout(state, colony, ship, events);
    ship.x += cos(ship.heading) * ship.speed * PER_TICK;
    ship.y += sin(ship.heading) * ship.speed * PER_TICK;
  }
  for (const b of colony.buildings) if (b.kind === 'turret') runTurret(state, colony, b, events);
  land(state, colony, events);
  colony.ships = colony.ships.filter((s) => s.hp > 0 && !(s.mode === 'leave' && (s.y < -EDGE - 60 || Math.abs(s.x) > EDGE || s.y > EDGE)));
  if (before && !underAttack(colony)) {
    colony.focus = null;
    events.push({ type: 'raidOver', rock: colony.rock });
  }
}

export const raid: System = {
  slice: {
    name: 'raid',
    whole: shape<RaidState>({ sent: count, coming: list(shape<Coming>({ who: one('kryll', 'hollum', 'grund', 'helion'), rock: count, ships: count, volleys: count, due: count })) }),
  },
  start(state) { state.raid = { sent: 0, coming: [] }; },
  apply(state, command: Command, events) {
    if (command.type === 'focus') {
      const colony = colonyAt(state, command.rock);
      if (colony !== undefined) colony.focus = colony.focus === command.ship ? null : command.ship;
      return true;
    }
    if (command.type !== 'effect' || !('raid' in command.effect)) return false;
    planRaid(state, { rock: command.rock, ...command.effect.raid, ...(contractOf(state).sides === undefined ? {} : { due: apart(state, state.tick + ANNOUNCED_DAYS * DAY) }) }, events);
    events.push(command);
    return true;
  },
  step(state, events) {
    launchDue(state, events);
    for (const colony of state.rocks) stepRaid(state, colony, events);
  },
};
