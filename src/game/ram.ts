/**
 * The ramming run: about a minute of flying Anvil into somebody's rock while they fire everything they have. The rest of
 * the belt holds its breath meanwhile, so a run costs no days. What it looks like is worked out from `seen`, because
 * nothing here fires before it is pointing at what it means to hit.
 */
import { headingOf } from './angle';
import { CELLS, COMMAND_CELL, FLAT, TAU, column, ground, row, turnBetween, type Point } from './board';
import { count, flag, list, number, one, orNull, shape } from './check';
import { BUILDINGS, TICKS_PER_SECOND } from './content';
import { BARREL, TURRET, inPicture, strike } from './raid';
import { createRng } from './rng';
import { colonyAt, type Building, type Colony, type GameState } from './state';
import type { GameEvent } from './systems';

const PER_TICK = 1 / TICKS_PER_SECOND;

/** Something of theirs on its way to us. `x` is across the way and `z` how far ahead of us, both in steps of a screen 390 wide. */
export interface Threat {
  readonly id: number;
  readonly kind: 'round' | 'missile' | 'ship';
  x: number;
  z: number;
  /** How far above the ground of our rock it is. */
  up: number;
  /** Sideways, a second. */
  drift: number;
  /** Where a round will come down. */
  readonly to: number;
  hp: number;
  /** Ticks since it was sent. */
  age: number;
  cool: number;
}
export interface Run {
  readonly target: number;
  /** How far it is to their rock, and how much of that goes by in a second. */
  far: number;
  speed: number;
  /** Where Anvil is across the way, and where it is being steered. */
  x: number;
  aim: number;
  overburn: boolean;
  phase: 'flying' | 'veered' | 'crash';
  /** Ticks since the run began, and since its last phase did. */
  age: number;
  since: number;
  threats: Threat[];
  /** What is left of each rock, in hundredths, once they have met. */
  kept: { readonly ours: number; readonly theirs: number } | null;
}
const threat = shape<Threat>({
  id: count, kind: one('round', 'missile', 'ship'), x: number, z: number, up: number, drift: number, to: number, hp: number, age: count, cool: count,
});
export const wholeRun = orNull(shape<Run>({
  target: count, far: number, speed: number, x: number, aim: number, overburn: flag, phase: one('flying', 'veered', 'crash'), age: count, since: count, threats: list(threat),
  kept: orNull(shape<NonNullable<Run['kept']>>({ ours: count, theirs: count })),
}));

export type RamCommand =
  | { readonly type: 'ram'; readonly rock: number }
  /** From -1 to 1 across the way. */
  | { readonly type: 'steer'; readonly across: number }
  | { readonly type: 'overburn'; readonly on: boolean }
  | { readonly type: 'veer' };
export type RamEvent =
  | { readonly type: 'ramBegan' | 'veered' | 'ramOver' }
  | { readonly type: 'rammed'; readonly rock: number }
  /** Somebody's gun went off. Points are across the way, as `seen` gives them. */
  | { readonly type: 'ramShot'; readonly ours: boolean; readonly from: Point; readonly to: Point; readonly building: number | null }
  | { readonly type: 'ramDown'; readonly what: Threat['kind']; readonly at: Point }
  | { readonly type: 'ramMissed'; readonly at: Point }
  | { readonly type: 'engineBroke'; readonly rock: number; readonly cell: number };

/** The way there: its length, how far Anvil can go to each side, and how fast. */
export const WAY = { long: 1800, side: 100, slide: 118 } as const;
/** How the way is seen: from behind Anvil and above it, with everything drawn smaller the further ahead it is. */
const FOCUS = 260, HORIZON = 330;
/** How big the two rocks are drawn, as a share of the usual board, when they are here. */
export const SIZES = { ours: 0.5, theirs: 0.88 } as const;
/** How far above ours the middle of theirs is when they meet. */
export const ABOVE = 225;
export interface Seen extends Point { readonly size: number }
/** Where a place on the way is on the screen, from the middle of the way beside Anvil. */
export function seen(x: number, z: number, up = 0): Seen {
  const size = FOCUS / (FOCUS + Math.max(-120, z));
  return { x: x * size, y: -HORIZON * (1 - size) - up * size, size };
}
/** A cell of their rock, as a place on the way. */
const theirs = (run: Run, cell: number): { x: number; z: number; up: number } => {
  const p = inPicture(ground(cell), BARREL.high);
  return { x: p.x * SIZES.theirs, z: run.far, up: ABOVE - p.y * SIZES.theirs };
};

/** Seconds of holding before the first engine breaks, and between that and the next. */
const HEAT = { first: 5, next: 2.5, cools: 0.35 } as const;
const enginesOf = (colony: Colony): Building[] => colony.buildings.filter((b) => b.kind === 'engine' && b.on);
/** With no engine left the rock still drifts on, so every run comes to an end. */
const DRIFT = 14;
/** What the engines can keep up: each one more adds something, and burning too hard adds half as much again. */
export const topSpeed = (state: GameState, engines: number, overburn: boolean): number =>
  engines === 0 ? DRIFT : (18 + 7 * Math.min(engines, 6)) * state.rules.engineSpeed * (overburn ? 1.55 : 1);
/** Veering off takes this many seconds. After that it is too late. */
export const LAST_CHANCE = 4;
export const secondsLeft = (run: Run): number => run.far / Math.max(1, run.speed);
export const canVeer = (run: Run): boolean => run.phase === 'flying' && secondsLeft(run) > LAST_CHANCE;

/** How heavy a rock is: the rock itself, and everything on it. */
const weight = (colony: Colony): number => 24 + colony.buildings.reduce((sum, b) => sum + (b.kind === 'shield' && b.on ? 4 : b.hurt ? 0.5 : 1), 0);
export interface Likely { readonly ours: number; readonly theirs: number; readonly breaks: boolean }
/** What would be left of both, in hundredths, if they met at this speed and this far from the middle. */
export function likely(state: GameState, target: Colony, speed: number, off = 0): Likely {
  const force = (speed / 34) * (weight(state.rocks[0]) / weight(target)) * (1 - 0.4 * Math.min(1, Math.abs(off) / WAY.side));
  const share = (least: number, most: number, at: number): number => Math.round(Math.max(least, Math.min(most, at)));
  return { ours: share(15, 85, 5 + 55 * force), theirs: share(0, 90, 100 - 90 * force), breaks: force >= 1 };
}
export const likelyNow = (state: GameState, run: Run): Likely => {
  const target = colonyAt(state, run.target);
  return target === undefined ? { ours: 100, theirs: 0, breaks: false } : likely(state, target, run.speed, run.x);
};

/** Ships that come out to stop us. Whatever stands on their rock decides, until fleets have a place of their own to be read from. */
const shipsOf = (colony: Colony): number => Math.ceil(colony.buildings.filter((b) => b.kind === 'turret').length / 2);
/** Seconds between two rounds of a turret, and between two missiles from the command centre. */
const EVERY = { turret: 7, missile: 10 } as const;
/** Half the width of Anvil that a round can hit, and that a missile can. */
const REACH = { round: 46, missile: 62 } as const;
/** Ticks after they have met, and after veering off, until it is over. */
export const CRASH_TICKS = 8 * TICKS_PER_SECOND;
const VEER_TICKS = 3 * TICKS_PER_SECOND;

export function beginRun(state: GameState, target: number, events: GameEvent[]): boolean {
  const colony = colonyAt(state, target), engines = enginesOf(state.rocks[0]).length;
  if (state.burn.run !== null || colony === undefined || colony.owner === 'us' || engines === 0) return false;
  state.burn.run = {
    target, far: WAY.long, speed: topSpeed(state, engines, false) * 0.4, x: 0, aim: 0, overburn: false, phase: 'flying', age: 0, since: 0, threats: [], kept: null,
  };
  events.push({ type: 'ramBegan' });
  return true;
}

export function applyRun(run: Run, command: RamCommand, events: GameEvent[]): void {
  if (run.phase !== 'flying') return;
  if (command.type === 'steer') run.aim = Math.max(-1, Math.min(1, command.across)) * WAY.side;
  if (command.type === 'overburn') run.overburn = command.on;
  if (command.type === 'veer' && canVeer(run)) { run.phase = 'veered'; run.since = 0; run.overburn = false; run.threats = []; events.push({ type: 'veered' }); }
}

/** Heats the engines that are burning too hard. The oldest goes first, and none of them comes back. */
function burnEngines(state: GameState, run: Run, events: GameEvent[]): void {
  const [anvil] = state.rocks, engines = enginesOf(anvil), { heat } = state.burn;
  for (const [n, engine] of engines.entries()) {
    const was = heat[engine.id] ?? 0, now = Math.max(0, was + (run.overburn ? PER_TICK / (HEAT.first + n * HEAT.next) : -PER_TICK * HEAT.cools));
    heat[engine.id] = now;
    if (now < 1) continue;
    anvil.buildings = anvil.buildings.filter((b) => b !== engine);
    events.push({ type: 'engineBroke', rock: 0, cell: engine.cell });
  }
  const top = topSpeed(state, enginesOf(anvil).length, run.overburn), off = top - run.speed;
  // Nothing slows a rock down out here but its own engines, so what is lost goes slowly.
  run.speed += off > 0 ? Math.min(off, 7 * PER_TICK) : Math.max(off, -1.5 * PER_TICK);
}

/** They open fire: each turret in its turn, missiles from the command centre, and ships that come out to meet us. */
function send(state: GameState, run: Run, target: Colony): void {
  const rng = createRng(state.rng), add = (kind: Threat['kind'], cell: number, to: number, hp: number, drift = 0): void => {
    run.threats.push({ id: state.nextId, kind, ...theirs(run, cell), drift, to, hp, age: 0, cool: 40 });
    state.nextId += 1;
  };
  const every = (seconds: number, n: number, of: number): boolean => (run.age + Math.round((n / of) * seconds * TICKS_PER_SECOND)) % Math.round(seconds * TICKS_PER_SECOND) === 0;
  if (run.age > 4 * TICKS_PER_SECOND && run.far > 130) {
    const guns = target.buildings.filter((b) => b.kind === 'turret' && b.on);
    guns.forEach((gun, n) => { if (every(EVERY.turret, n, guns.length)) add('round', gun.cell, Math.max(-WAY.side, Math.min(WAY.side, run.x + (rng.next() - 0.5) * 120)), 1); });
    if (run.age > 10 * TICKS_PER_SECOND && run.far > 300 && every(EVERY.missile, 0, 1)) add('missile', COMMAND_CELL, 0, 3, (rng.next() - 0.5) * 160);
  }
  const ships = shipsOf(target);
  for (let n = 0; n < ships; n += 1) if (run.age === (14 + n * 7) * TICKS_PER_SECOND) add('ship', COMMAND_CELL, n % 2 === 0 ? -1 : 1, 9);
  state.rng = rng.state;
}

/** Hits whatever stands nearest to where it came down. The command centre is well dug in. */
function comeDown(state: GameState, run: Run, x: number, events: GameEvent[]): void {
  const [anvil] = state.rocks, at = (x - run.x) / SIZES.ours, near = (b: Building): number => Math.abs(ground(b.cell).x - at) + ground(b.cell).y * 0.25;
  const hit = anvil.buildings.filter((b) => b.kind !== 'command').sort((a, b) => near(a) - near(b))[0];
  if (hit === undefined) return;
  const p = inPicture(ground(hit.cell), 18);
  strike(state, anvil, hit.cell, { x: p.x + 4, y: p.y - 20 }, events);
}

const SHIP = { stands: 230, stays: 11 } as const;
function fly(state: GameState, run: Run, thing: Threat, events: GameEvent[]): boolean {
  thing.age += 1;
  if (thing.kind === 'ship') {
    // Out to its side, a while of weaving and firing in front of us, and past.
    const seconds = thing.age * PER_TICK, leaving = seconds > SHIP.stays, side = thing.to;
    const across = side * (leaving ? 330 : 95 + 45 * (Math.floor(seconds / 2.2) % 2)), ahead = leaving ? -100 : Math.min(SHIP.stands, run.far);
    thing.drift += Math.max(-4, Math.min(4, (across - thing.x) * 1.1 - thing.drift));
    thing.x += thing.drift * PER_TICK;
    thing.z += Math.max(-300, Math.min(120, (ahead - thing.z) * 1.1)) * PER_TICK;
    thing.up += ((leaving ? 90 : 120) - thing.up) * PER_TICK;
    thing.cool = Math.max(0, thing.cool - 1);
    if (!leaving && thing.cool === 0 && Math.abs(thing.z - SHIP.stands) < 40) {
      thing.cool = 75;
      run.threats.push({ id: state.nextId, kind: 'round', x: thing.x, z: thing.z, up: thing.up - 12, drift: 0, to: run.x, hp: 1, age: 0, cool: 0 });
      state.nextId += 1;
    }
    return thing.z > -90;
  }
  if (thing.kind === 'missile') {
    // It looks for us until it is close. Then it can only go straight on.
    if (thing.z > 110) thing.drift += Math.max(-3, Math.min(3, (run.x - thing.x) * 0.9 - thing.drift));
    thing.x += thing.drift * PER_TICK;
    const left = Math.max(1, thing.z);
    thing.z -= Math.max(95, run.far * 0.2) * PER_TICK;
    thing.up += ((10 - thing.up) / left) * 1.4 * (left - thing.z);
  } else {
    const left = Math.max(1, thing.z), step = Math.min(left, Math.max(120, run.far * 0.45) * PER_TICK);
    thing.x += ((thing.to - thing.x) * step) / left;
    thing.up += ((6 - thing.up) * step) / left;
    thing.z -= step;
  }
  if (thing.z > 0.5) return true;
  if (Math.abs(thing.x - run.x) < REACH[thing.kind]) { comeDown(state, run, thing.x, events); if (thing.kind === 'missile') comeDown(state, run, thing.x + 26, events); }
  else events.push({ type: 'ramMissed', at: seen(thing.x, 0) });
  return false;
}

/** Our own turrets: each turns to the nearest thing it can hit, and fires once its barrels are on it. */
function defend(state: GameState, run: Run, events: GameEvent[]): void {
  const near = run.threats.filter((t) => t.kind !== 'round' && t.z < 620 && t.z > 0).sort((a, b) => a.z - b.z);
  for (const turret of state.rocks[0].buildings) {
    if (turret.kind !== 'turret' || !turret.on) continue;
    turret.cool = Math.max(0, turret.cool - 1);
    const base = inPicture(ground(turret.cell), BARREL.high), from = { x: run.x + base.x * SIZES.ours, y: base.y * SIZES.ours };
    const target = near[0], to = target === undefined ? null : seen(target.x, target.z, target.up);
    const off = turnBetween(turret.aim, to === null ? -Math.PI / 2 : headingOf((to.y - from.y) / FLAT, to.x - from.x));
    turret.aim = (turret.aim + Math.max(-TURRET.turn, Math.min(TURRET.turn, off)) + TAU) % TAU;
    if (target === undefined || to === null || Math.abs(off) > TURRET.aim || turret.cool > 0) continue;
    turret.cool = 16;
    events.push({ type: 'ramShot', ours: true, from, to, building: turret.id });
    // Far away, most of it goes wide.
    const rng = createRng(state.rng);
    if (rng.next() < 0.85 - target.z / 900) target.hp -= 1;
    state.rng = rng.state;
    if (target.hp > 0) continue;
    run.threats = run.threats.filter((t) => t !== target);
    near.shift();
    events.push({ type: 'ramDown', what: target.kind, at: to });
  }
}

/** Takes away what the crash did. What stood nearest to where they met goes first, and leaves craters behind. */
function shatter(colony: Colony, kept: number, fromBack: boolean, holes: number, events: GameEvent[]): void {
  const far = (cell: number): number => (column(cell) + row(cell)) * (fromBack ? 1 : -1), standing = colony.buildings.filter((b) => b.kind !== 'command').sort((a, b) => far(a.cell) - far(b.cell));
  const gone = new Set(standing.slice(0, Math.round((standing.length * (100 - kept)) / 100)));
  colony.buildings = colony.buildings.filter((b) => !gone.has(b));
  const open = Array.from({ length: CELLS }, (_, cell) => cell).filter((cell) => !colony.site.craters.includes(cell) && !colony.buildings.some((b) => b.cell === cell)).sort((a, b) => far(a) - far(b));
  colony.site = { ...colony.site, craters: [...colony.site.craters, ...open.slice(0, holes)] };
  for (const b of gone) events.push({ type: 'destroyed', rock: colony.rock, cell: b.cell, at: inPicture(ground(b.cell)) });
}

function meet(state: GameState, run: Run, target: Colony, events: GameEvent[]): void {
  const { ours, theirs: left, breaks } = likelyNow(state, run);
  run.phase = 'crash';
  run.since = 0;
  run.overburn = false;
  run.threats = [];
  run.kept = { ours, theirs: left };
  shatter(state.rocks[0], ours, true, 3, events);
  shatter(target, left, false, 5, events);
  if (breaks) {
    target.buildings = target.buildings.filter((b) => b.kind !== 'command');
    events.push({ type: 'fallen', rock: target.rock, owner: target.owner });
  }
  events.push({ type: 'rammed', rock: target.rock });
}

export function stepRun(state: GameState, run: Run, events: GameEvent[]): void {
  const target = colonyAt(state, run.target);
  run.age += 1;
  run.since += 1;
  if (target === undefined || (run.phase !== 'flying' && run.since >= (run.phase === 'crash' ? CRASH_TICKS : VEER_TICKS))) {
    state.burn.run = null;
    state.burn.heat = {};
    events.push({ type: 'ramOver' });
    return;
  }
  if (run.phase === 'crash') return;
  run.x += Math.max(-WAY.slide, Math.min(WAY.slide, (run.aim - run.x) * 2.6)) * PER_TICK;
  if (run.phase === 'veered') return;
  burnEngines(state, run, events);
  run.far -= run.speed * PER_TICK;
  send(state, run, target);
  run.threats = [...run.threats].filter((thing) => fly(state, run, thing, events)).concat(run.threats.filter((t) => t.age === 0));
  defend(state, run, events);
  if (run.far <= 0) meet(state, run, target, events);
}
/** What a run needs, in words for the player. Null when it can begin. */
export const runLacks = (state: GameState): string | null => (enginesOf(state.rocks[0]).length === 0 ? `Needs a working ${BUILDINGS.engine.name.toLowerCase()}` : null);
