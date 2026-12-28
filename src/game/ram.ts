/**
 * The ramming run: about a minute of flying Anvil into somebody's rock while they fire everything they have. The rest of
 * the belt holds its breath meanwhile, so a run costs no days. What it looks like is worked out from `seen`, because
 * nothing here fires before it is pointing at what it means to hit.
 */
import { cos, headingOf, sin } from './angle';
import { beltRock, daysTo, inPieces } from './belt';
import { CELLS, COMMAND_CELL, FLAT, TAU, column, ground, row, turnBetween, type Point } from './board';
import { count, flag, list, number, one, orNull, shape } from './check';
import { TICKS_PER_SECOND } from './content';
import { CONTEMPT } from './contempt';
import { isHome } from './fleet';
import { barred } from './joining';
import { burnsADay, lieBeside, skyOver } from './move';
import { inPicture, strike } from './raid';
import { changeTrust, isBlamed, MOST_TRUST, provoke, RIVALS, silence, whatIf } from './relations';
import { createRng } from './rng';
import { onOurSide, OUR_SIDE } from './sides';
import { guardsRecord, leaveCourt, RECORD, tooLate } from './court';
import { colonyAt, type Building, type Colony, type GameState, type Rival, type Side } from './state';
import type { GameEvent } from './systems';
import { hauler } from './trade';
import { barrelOf, shootsShips, turretStats, TURRETS } from './turrets';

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
/** Their command centre goes, or stays, or ours goes. */
type Verdict = (typeof VERDICTS)[number];
const VERDICTS = ['breaks', 'holds', 'deadly'] as const;
/** What went wrong, for whoever wants to do better next time. */
export type Failing = (typeof FAILINGS)[number];
const FAILINGS = ['slow', 'side', 'burned'] as const;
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
  /** What the panel says will come of it. It follows what is likely, but not every twitch of the wheel. */
  says: Verdict;
  /** For how many ticks something else has been likely. */
  doubt: number;
  /** The engine that broke last, and how old the run was then. */
  lost: { readonly cell: number; readonly at: number } | null;
  /** Ticks since the run began, and since its last phase did. */
  age: number;
  since: number;
  threats: Threat[];
  /** What is left of each rock, in hundredths, once they have met. */
  kept: { readonly ours: number; readonly theirs: number; readonly breaks: boolean; readonly why: Failing | null } | null;
}
const threat = shape<Threat>({
  id: count, kind: one('round', 'missile', 'ship'), x: number, z: number, up: number, drift: number, to: number, hp: number, age: count, cool: count,
});
export const wholeRun = orNull(shape<Run>({
  target: count, far: number, speed: number, x: number, aim: number, overburn: flag, says: one(...VERDICTS), doubt: count, lost: orNull(shape<NonNullable<Run['lost']>>({ cell: count, at: count })), phase: one('flying', 'veered', 'crash'), age: count, since: count, threats: list(threat),
  kept: orNull(shape<NonNullable<Run['kept']>>({ ours: count, theirs: count, breaks: flag, why: one(null, ...FAILINGS) })),
}));

export type RamCommand =
  | { readonly type: 'ram'; readonly rock: number }
  /** From -1 to 1 across the way. */
  | { readonly type: 'steer'; readonly across: number }
  | { readonly type: 'overburn'; readonly on: boolean }
  /** Veers off, hurries through the crash, or goes home after it. */
  | { readonly type: 'veer' | 'hurry' | 'home' };
export type RamEvent =
  | { readonly type: 'ramBegan' | 'veered' | 'ramOver' }
  /** The engines can be heard. This comes over and over, for as long as they burn. */
  | { readonly type: 'roar' | 'overRoar' }
  | { readonly type: 'collided'; readonly rock: number }
  /** Somebody's gun went off. Points are across the way, as `seen` gives them. */
  | { readonly type: 'ramShot'; readonly from: Point; readonly to: Point; readonly building: number | null }
  | { readonly type: 'ramDown'; readonly what: Threat['kind']; readonly at: Point }
  | { readonly type: 'ramMissed'; readonly at: Point }
  | { readonly type: 'engineBroke'; readonly rock: number; readonly cell: number };

/** The way there: its length, how far Anvil can go to each side, how fast, and how quickly it answers. */
export const WAY = { long: 1800, side: 180, slide: 215, turn: 3.2 } as const;
/** How the way is seen: from behind Anvil and above it, with everything drawn smaller the further ahead it is. */
const FOCUS = 260, HORIZON = 330;
/** How big the two rocks are drawn, as a share of the usual board, when they are here. */
export const SIZES = { ours: 0.68, theirs: 1.12 } as const;
/** How far above ours the middle of theirs is when they meet. */
export const ABOVE = 285;
/** The picture goes along with Anvil most of the way, so there is room to dodge though the rock nearly fills it. */
const FOLLOW = 0.72;
export interface Seen extends Point { readonly size: number }
/** Where a place on the way is on the screen, from the middle of the screen beside Anvil. `from` is where Anvil is. */
export function seen(from: number, x: number, z: number, up = 0): Seen {
  const size = FOCUS / (FOCUS + Math.max(-120, z));
  return { x: (x - from * FOLLOW) * size, y: -HORIZON * (1 - size) - up * size, size };
}
/** A cell of their rock, as a place on the way. */
const theirs = (run: Run, cell: number): { x: number; z: number; up: number } => {
  const p = inPicture(ground(cell), TURRETS.turret.muzzles[0].high);
  return { x: p.x * SIZES.theirs, z: run.far, up: ABOVE - p.y * SIZES.theirs };
};

/** Seconds of holding that each engine can take, the oldest first. With three, the last one lasts long enough for a beginner to see it work once. */
const HEAT = { lasts: [7, 22, 45], cools: 0.3 } as const;
const enginesOf = (colony: Colony): Building[] => colony.buildings.filter((b) => b.kind === 'engine' && b.on);
/** What none, one, two and three engines can keep up. With none left the rock drifts on, so every run comes to an end. */
const SPEEDS = [29, 32.5, 36.5, 39.5] as const;
export const topSpeed = (state: GameState, engines: number, overburn: boolean): number => (engines === 0 ? SPEEDS[0] : (SPEEDS[engines] ?? SPEEDS[3]) * state.rules.engineSpeed * (overburn ? 1.35 : 1));
/** Veering off takes this many seconds. After that it is too late. */
export const LAST_CHANCE = 4;
export const secondsLeft = (run: Run): number => run.far / Math.max(1, run.speed);
export const canVeer = (run: Run): boolean => run.phase === 'flying' && secondsLeft(run) > LAST_CHANCE;

/** The run that ends the story, with everybody off the rock. */
const isFinal = ({ court: { phase } }: GameState): boolean => phase === 'ram';
/** How heavy a rock is: the rock itself, and everything on it. */
const weight = (colony: Colony): number => 24 + colony.buildings.reduce((sum, b) => sum + (b.kind === 'shield' && b.on ? 4 : b.hurt ? 0.5 : 1), 0);
/** Below this much left of us, our command centre goes too. */
const DEADLY = 25;
export interface Likely { readonly ours: number; readonly theirs: number; /** Whether their command centre goes, and whether ours does. */ readonly breaks: boolean; readonly deadly: boolean }
/** What would be left of both, in hundredths, if they met at this speed and this far from the middle. */
export function likely(state: GameState, target: Colony, speed: number, off = 0): Likely {
  // The last one ends the story however it is flown. Nothing is left of either, and nobody else is on board to be lost.
  if (isFinal(state)) return { ours: 0, theirs: 0, breaks: true, deadly: false };
  const force = ((speed - 14) / 27) * (weight(state.rocks[0]) / weight(target)) * (1 - 0.35 * Math.min(1, Math.abs(off) / WAY.side));
  const share = (least: number, most: number, at: number): number => Math.round(Math.max(least, Math.min(most, at)));
  const ours = share(5, 90, 62 * force);
  return { ours, theirs: share(0, 90, 100 - 78 * force), breaks: force >= 1, deadly: ours < DEADLY };
}
export const likelyNow = (state: GameState, run: Run): Likely => {
  const target = colonyAt(state, run.target);
  return target === undefined ? { ours: 100, theirs: 0, breaks: false, deadly: false } : likely(state, target, run.speed, run.x);
};

/** Ships that come out to stop us. Fewer than a fleet of ours would meet, because a run is over in a minute and shoots back with turrets only. */
const shipsOf = (colony: Colony): number => Math.ceil(colony.buildings.filter(shootsShips).length / 2);
/** Seconds between two rounds of a turret, and between two missiles from the command centre. */
const EVERY = { turret: 9, missile: 11 } as const;
/** Half the width of Anvil that a round can hit, and that a missile can. */
const REACH = { round: 112, missile: 128 } as const;
/** Ticks until the dust has settled. After that it waits for the player. */
export const CRASH_TICKS = 6.4 * TICKS_PER_SECOND;
/** The last of all is over sooner. What became of both is told from somewhere else, because nobody is here to see it. */
const FLASH_TICKS = 3 * TICKS_PER_SECOND;
const VEER_TICKS = 3 * TICKS_PER_SECOND;

/** How near we have to be on the map before a run can begin, in its steps. */
export const RUN_UP = 24;
/** What a run needs, in words for the player. Null when it can begin. */
export function runLacks(state: GameState, target: number): string | null {
  const need = burnsADay(state), left = hauler(state), [anvil] = state.rocks, there = colonyAt(state, target), ours = ({ side }: { readonly side: Side }): boolean => side === 'us';
  if (there === undefined || inPieces(state, target)) return 'Nobody lives there';
  if (there.owner === 'us') return 'That rock is ours';
  if (onOurSide(state, target)) return OUR_SIDE;
  if (barred(state, target) !== null) return barred(state, target);
  if (guardsRecord(state, target)) return RECORD;
  // What flies over either rock would hang in the air for the whole run, and come down on whatever is left.
  return enginesOf(anvil).length === 0 ? 'Needs a working engine' : state.burn.flight !== null ? 'We are under way' : skyOver(anvil) !== null ? skyOver(anvil)
    : there.ships.some(ours) ? 'Not while our own ships are over them' : there.missiles.some(ours) ? 'Not while our own missiles come down there'
    : left.docked ? 'Not while the hauler is tied up here' : tooLate(state, target, 0) !== null ? tooLate(state, target, 0) : daysTo(state, 0, target, 1) > RUN_UP ? 'Too far away to ram: move the rock beside them first'
    : state.rocks[0].stores.ember < need ? `Needs ${need} ember` : null;
}
/** What is likely to be left of us, from no overburn at all to all of it, and whether their command centre can go. Whatever they hit on the way comes off that. */
export function forecast(state: GameState, target: Colony): { readonly least: number; readonly most: number; readonly breaks: 'easily' | 'overburning' | 'no' } {
  const engines = enginesOf(state.rocks[0]).length, calm = likely(state, target, topSpeed(state, engines, false)), hard = likely(state, target, topSpeed(state, engines, true));
  return { least: calm.ours, most: hard.ours, breaks: calm.breaks ? 'easily' : hard.breaks ? 'overburning' : 'no' };
}

/** What it costs to have flown into them, whether they broke or not. Whoever liked us has seen it, but for the ones we did it for, unless an agent has put the blame on somebody else. */
function payWithTrust(state: GameState, who: Rival, events: GameEvent[]): void {
  if (isBlamed(state, who)) return;
  changeTrust(state, who, -MOST_TRUST, events);
  state.relations.grudge[who] += 2;
  for (const other of RIVALS) if (other !== who && other !== state.sides.ally && state.relations.trust[other] >= 3) changeTrust(state, other, -1, events);
}
/** The trust that ramming a rock would cost, worked out on a copy by the rules themselves, so that the card can promise it. */
export function ramCosts(state: GameState, rock: number): { readonly lost: Readonly<Record<Rival, number>>; readonly truce: boolean; /** Who is blamed instead of us, and then it costs none. */ readonly blamed: Rival | null } {
  const who = colonyAt(state, rock)?.owner, { relations: now } = state, lost = { kryll: 0, hollum: 0, grund: 0 };
  if (who === undefined || who === 'us') return { lost, truce: false, blamed: null };
  const then = whatIf(state);
  provoke(then, who, []);
  payWithTrust(then, who, []);
  for (const each of RIVALS) lost[each] = now.trust[each] - then.relations.trust[each];
  return { lost, truce: now.truce[who] !== then.relations.truce[who], blamed: isBlamed(then, who) ? then.relations.blame?.on ?? null : null };
}

/** The player's own way into a run. An ending that calls for one can go straight to `beginRun`, which asks for nothing. */
export function askRun(state: GameState, target: number, events: GameEvent[]): void {
  if (runLacks(state, target) !== null) return;
  state.rocks[0].stores.ember -= burnsADay(state);
  beginRun(state, target, events);
}
export function beginRun(state: GameState, target: number, events: GameEvent[]): void {
  const colony = colonyAt(state, target), engines = enginesOf(state.rocks[0]).length;
  if (state.burn.run !== null || colony === undefined || colony.owner === 'us') return;
  state.burn.run = {
    target, far: WAY.long, speed: topSpeed(state, engines, false) * 0.8, x: 0, aim: 0, overburn: false, says: 'holds', doubt: 0, lost: null, phase: 'flying', age: 0, since: 0, threats: [], kept: null,
  };
  provoke(state, colony.owner, events);
  events.push({ type: 'ramBegan' });
}

export function applyRun(state: GameState, run: Run, command: RamCommand, events: GameEvent[]): void {
  if (run.phase === 'crash') {
    if (command.type === 'hurry') run.since = Math.max(run.since, CRASH_TICKS);
    if (command.type === 'home' && run.since >= CRASH_TICKS) endRun(state, run, events);
    return;
  }
  if (run.phase !== 'flying') return;
  if (command.type === 'steer') run.aim = Math.max(-1, Math.min(1, command.across)) * WAY.side;
  if (command.type === 'overburn') run.overburn = command.on;
  if (command.type === 'veer' && canVeer(run)) { run.phase = 'veered'; run.since = 0; run.overburn = false; run.threats = []; events.push({ type: 'veered' }); }
}

function endRun(state: GameState, run: Run, events: GameEvent[]): void {
  const who = colonyAt(state, run.target)?.owner;
  if (run.kept !== null) { lieBeside(state, run.target); leaveCourt(state, run.target); }
  // Said once we are home again, where it can be read.
  if (run.kept?.breaks === true && who !== undefined && who !== 'us') silence(state, who, events);
  state.burn.run = null;
  state.burn.heat = {};
  events.push({ type: 'ramOver' });
}

/** Ticks between two breaths of the engines. */
const ROAR = 22;
/** Heats the engines that are burning too hard. The oldest goes first, and none of them comes back. */
function burnEngines(state: GameState, run: Run, events: GameEvent[]): void {
  const [anvil] = state.rocks, engines = enginesOf(anvil), { heat } = state.burn, gone = Object.values(heat).filter((hot) => hot >= 1).length;
  for (const [n, engine] of engines.entries()) {
    const was = heat[engine.id] ?? 0, now = Math.max(0, was + (run.overburn ? PER_TICK / (HEAT.lasts[n + gone] ?? HEAT.lasts[2]) : -PER_TICK * HEAT.cools));
    heat[engine.id] = now;
    if (now < 1) continue;
    anvil.buildings = anvil.buildings.filter((b) => b !== engine);
    run.lost = { cell: engine.cell, at: run.age };
    events.push({ type: 'engineBroke', rock: 0, cell: engine.cell });
  }
  // Whoever still holds the button has nothing left to burn.
  if (enginesOf(anvil).length === 0) run.overburn = false;
  if (run.age % ROAR === 0 && enginesOf(anvil).length > 0) events.push({ type: run.overburn ? 'overRoar' : 'roar' });
  const top = topSpeed(state, enginesOf(anvil).length, run.overburn), off = top - run.speed;
  // Nothing slows a rock down out here but its own engines, so what is lost goes slowly.
  run.speed += off > 0 ? Math.min(off, 9 * PER_TICK) : Math.max(off, -0.45 * PER_TICK);
}

/** They open fire: each turret in its turn, missiles from the command centre, and ships that come out to meet us. */
function send(state: GameState, run: Run, target: Colony): void {
  const rng = createRng(state.rng), add = (kind: Threat['kind'], cell: number, to: number, hp: number, drift = 0): void => {
    run.threats.push({ id: state.nextId, kind, ...theirs(run, cell), drift, to, hp, age: 0, cool: 40 });
    state.nextId += 1;
  };
  const every = (seconds: number, n: number, of: number): boolean => (run.age + Math.round((n / of) * seconds * TICKS_PER_SECOND)) % Math.round(seconds * TICKS_PER_SECOND) === 0;
  if (run.age > 4 * TICKS_PER_SECOND && run.far > 130) {
    const guns = target.buildings.filter((b) => shootsShips(b) && b.on);
    guns.forEach((gun, n) => { if (every(EVERY.turret, n, guns.length)) add('round', gun.cell, Math.max(-WAY.side, Math.min(WAY.side, run.x + (rng.next() - 0.5) * 260)), 1); });
    if (run.age > 10 * TICKS_PER_SECOND && run.far > 300 && every(EVERY.missile, 0, 1)) add('missile', COMMAND_CELL, 0, 3, (rng.next() - 0.5) * 220);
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
    const across = side * (leaving ? 420 : 105 + 55 * (Math.floor(seconds / 2.2) % 2)), ahead = leaving ? -100 : Math.min(SHIP.stands, run.far);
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
    if (thing.z > 110) thing.drift += Math.max(-4, Math.min(4, Math.max(-105, Math.min(105, (run.x - thing.x) * 0.9)) - thing.drift));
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
  else events.push({ type: 'ramMissed', at: seen(run.x, thing.x, 0) });
  return false;
}

/** Our own turrets: each turns to the nearest thing it can hit, and fires once its barrels are on it. With nothing in the way they answer their guns. A catcher is only any use against missiles, and rests without one. */
function defend(state: GameState, run: Run, target: Colony, events: GameEvent[]): void {
  let near = run.threats.filter((t) => t.kind !== 'round' && t.z < 620 && t.z > 0).sort((a, b) => a.z - b.z);
  const answer = run.far < 1000 ? target.buildings.find((b) => shootsShips(b) && !b.hurt) : undefined;
  const cam = (x: number, z: number, up: number): Seen => seen(run.x, x, z, up);
  for (const turret of state.rocks[0].buildings) {
    const stats = turretStats(turret.kind);
    if (stats === undefined || !turret.on) continue;
    turret.cool = Math.max(0, turret.cool - 1);
    const base = inPicture(ground(turret.cell), stats.muzzles[0].high), here = cam(run.x, 0, 0), from = { x: here.x + base.x * SIZES.ours, y: base.y * SIZES.ours };
    const all = shootsShips(turret), prey = all ? near[0] : near.find((t) => t.kind === 'missile'), gun = all ? answer : undefined, place = prey ?? (gun === undefined ? undefined : theirs(run, gun.cell)), to = place === undefined ? null : cam(place.x, place.z, place.up);
    const heading = to === null ? -Math.PI / 2 : headingOf((to.y - from.y) / FLAT, to.x - from.x), off = turnBetween(turret.aim, heading);
    turret.aim = (turret.aim + Math.max(-stats.turn, Math.min(stats.turn, off)) + TAU) % TAU;
    if (place === undefined || to === null || Math.abs(off) > stats.aim || turret.cool > 0) continue;
    turret.cool = 14;
    turret.hits = 1 - turret.hits;
    const { side: right, ahead } = barrelOf(stats, turret), side = right * SIZES.ours, long = ahead * SIZES.ours;
    events.push({ type: 'ramShot', from: { x: from.x + cos(turret.aim) * long - sin(turret.aim) * side, y: from.y + (sin(turret.aim) * long + cos(turret.aim) * side) * FLAT }, to, building: turret.id });
    // Far away, most of it goes wide.
    const rng = createRng(state.rng), luck = rng.next();
    state.rng = rng.state;
    if (prey === undefined) { if (gun !== undefined && luck < 0.05) strike(state, target, gun.cell, inPicture(ground(gun.cell), 30), events); continue; }
    if (luck < 0.85 - prey.z / 900) prey.hp -= 1;
    if (prey.hp > 0) continue;
    run.threats = run.threats.filter((t) => t !== prey);
    near = near.filter((t) => t !== prey);
    events.push({ type: 'ramDown', what: prey.kind, at: to });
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

/** Why their command centre held. What would have been enough by itself comes first. */
function whyNot(state: GameState, run: Run, target: Colony): Failing {
  if (likely(state, target, run.speed).breaks) return 'side';
  const left = enginesOf(state.rocks[0]).length, broken = Object.values(state.burn.heat).filter((hot) => hot >= 1).length;
  return broken > 0 && run.speed < topSpeed(state, left + broken, false) ? 'burned' : 'slow';
}

function meet(state: GameState, run: Run, target: Colony, events: GameEvent[]): void {
  const { ours, theirs: left, breaks, deadly } = likelyNow(state, run);
  run.phase = 'crash';
  run.since = 0;
  run.overburn = false;
  run.threats = [];
  run.kept = { ours, theirs: left, breaks, why: breaks ? null : whyNot(state, run, target) };
  shatter(state.rocks[0], ours, true, 3, events);
  shatter(target, left, false, 5, events);
  if (breaks) {
    const spot = beltRock(state, target.rock);
    target.buildings = target.buildings.filter((b) => b.kind !== 'command');
    if (spot !== undefined) spot.broken = true;
    if (target.owner !== 'us' && !state.relations.broken.includes(target.owner)) state.relations.broken.push(target.owner);
    events.push({ type: 'fallen', rock: target.rock, owner: target.owner });
    // Nobody is left to fire its silos, or to put anything back.
    if (state.barrage.annex === target.rock) state.barrage.annex = null;
    // Asleep at its berth, the gunship goes down with it. Out hunting, it goes on: it answers to nobody.
    const { contempt, sunk } = state.fleet;
    if (contempt !== null && isHome(state, target.rock)) { contempt.hp = 0; sunk.push(CONTEMPT); events.push({ type: 'sunk', rock: target.rock, ship: CONTEMPT, at: inPicture(ground(COMMAND_CELL)) }); }
  }
  if (target.owner !== 'us') payWithTrust(state, target.owner, events);
  events.push({ type: 'collided', rock: target.rock });
  if (!deadly || run.says !== 'deadly') return;
  state.rocks[0].buildings = state.rocks[0].buildings.filter((b) => b.kind !== 'command');
}

/** Ticks for which something has to be likely before the panel says so, so that its words do not flicker as the rock is steered. */
const SURE = TICKS_PER_SECOND / 2;
function look(state: GameState, run: Run): void {
  const { breaks, deadly } = likelyNow(state, run), now = deadly ? 'deadly' : breaks ? 'breaks' : 'holds';
  run.doubt = now === run.says ? 0 : run.doubt + 1;
  // That our command centre is lost is only ever said while there is time to turn away.
  if (run.doubt < SURE || (now === 'deadly' && !canVeer(run))) return;
  run.says = now;
  run.doubt = 0;
}

export function stepRun(state: GameState, run: Run, events: GameEvent[]): void {
  const target = colonyAt(state, run.target);
  run.age += 1;
  run.since += 1;
  if (target === undefined || (run.phase === 'veered' && run.since >= VEER_TICKS)) { endRun(state, run, events); return; }
  if (run.phase === 'crash') { if (isFinal(state) && run.since >= FLASH_TICKS) endRun(state, run, events); return; }
  run.x += Math.max(-WAY.slide, Math.min(WAY.slide, (run.aim - run.x) * WAY.turn)) * PER_TICK;
  if (run.phase === 'veered') return;
  burnEngines(state, run, events);
  run.far -= run.speed * PER_TICK;
  send(state, run, target);
  run.threats = [...run.threats].filter((thing) => fly(state, run, thing, events)).concat(run.threats.filter((t) => t.age === 0));
  defend(state, run, target, events);
  look(state, run);
  if (run.far <= 0) meet(state, run, target, events);
}
