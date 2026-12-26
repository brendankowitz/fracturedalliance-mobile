/**
 * The flight in which we fetch somebody from half a boat. A warship goes by again and again and sweeps the wreckage with
 * its searchlight. Whatever stands in the light throws a shadow, and a small boat can wait in it, but the air in the wreck
 * runs down. Only the rules are here: where everything is, what the light sees, and when it is over.
 *
 * Places are in pixels of a picture 390 wide, y pointing down. We begin at 0, and the wreck is a long way up.
 */
import { distance as apart, turnBetween as between, TAU, type Point } from './board';
import { cos, headingOf, sin } from './angle';
import { createRng, mixSeed } from './rng';

/** What a piece of wreckage looks like. */
export type PieceKind = 'ribs' | 'bell' | 'tank' | 'pebble';
export interface Piece extends Point { readonly r: number; readonly kind: PieceKind; /** How it lies, and how fast it turns. */ readonly turn: number; readonly spin: number }
export type RescuePhase = 'fly' | 'aboard' | 'away' | 'lost' | 'done';
/** What has just happened, for the ear and for the words. */
export type RescueEvent = 'pass' | 'seen' | 'hidden' | 'bump' | 'hard' | 'near' | 'held' | 'aboard' | 'away' | 'found' | 'shot' | 'burst' | 'caught' | 'out' | 'done';
/** How kind the flight is. It grows with every second failure, and the last cannot be lost. */
export type Kindness = 0 | 1 | 2;

export const SIDE = 172, BOAT = { x: 0, y: -1640, r: 54 } as const;
/** How far up we can go: there is room to come back round the wreck, and nothing beyond it. */
export const TOP = BOAT.y - 115;
/** Where our own middle is when we hold on to the wreck, from the wreck's. */
export const DOCK = { x: 0, y: 62 } as const;
/** Ours, for touching things and for being seen. */
export const HULL = 13;
/** Half of how wide the light opens, and how far it reaches. What is drawn is a little wider than what is seen by it. */
export const BEAM = { half: 0.15, reach: 700 } as const;
/** Speeds are in pixels a second. */
/** How much of its search the light gives up for an engine at full power. */
const DRAWN = 0.9;
const FASTEST = 96, TURNING = 5.2, GENTLE = 46;
/** How far from the wreck the knocking is heard, and we begin to be slowed down. */
const NEAR = 430, SOFTLY = 110;
/** The warship: how far above us it goes by, how fast, how far out it turns round, where nobody sees it, and from where on its lamp is lit. */
const PASS = { above: 330, speed: 80, out: 300, lamp: 215, first: 3.8, bow: 26, rise: 24 } as const;
const ABOARD = 3.4, HOLDS = 0.55;
/** While nobody has failed yet, a hard knock throws us off for so many seconds, half of them without an engine, and the hatch takes nobody who still pushes harder than SOFT, which is nearly all the way: nobody finds the middle with a thumb. Whom it holds may tremble a little. */
const THROWN = 1.1, SOFT = 0.75, TREMBLES = 0.1;
/** After we have left: how long the warship takes to turn round where nobody sees it, and then when the light has found the wreck, when the guns begin at the earliest and the latest, how far apart they are, how long the light stays on what is left, and how long the end is. */
const END = { turns: 0.8, found: 2.8, soon: 3.4, late: 6.2, apart: 0.34, shots: 4, after: 5.6, looks: 1.5, clear: 190 } as const;

interface Ease { /** Seconds of air. */ readonly air: number; /** Seconds in the light until they know us. */ readonly eyes: number; /** Seconds between one time that the warship goes by and the next. */ readonly gap: number; /** Seconds for the light to swing there and back. */ readonly swing: number; /** How fast the lamp can turn, in radians a second. */ readonly turn: number }
const EASE: Readonly<Record<Kindness, Ease>> = {
  0: { air: 66, eyes: 2.1, gap: 4.6, swing: 4.6, turn: 1 },
  1: { air: 84, eyes: 2.6, gap: 3, swing: 6, turn: 0.7 },
  2: { air: 110, eyes: 3, gap: 5, swing: 7, turn: 0.5 },
};
export const kindnessAfter = (failures: number): Kindness => (failures < 2 ? 0 : failures < 4 ? 1 : 2);

export interface Warship { x: number; y: number; /** Where its bow points. */ heading: number; /** Where its lamp points. */ aim: number; /** Whether it is here, and whether its lamp is lit. */ here: boolean; lamp: boolean }
export interface Rescue {
  readonly kindness: Kindness;
  readonly pieces: readonly Piece[];
  phase: RescuePhase;
  /** Seconds since this phase began, and since the start. */
  since: number;
  time: number;
  /** What is left of the air, from 1 to 0. */
  air: number;
  readonly ship: { x: number; y: number; heading: number; /** Less than nothing while we bounce off something. */ speed: number };
  readonly guard: Warship;
  /** Whether the light is on us, and how nearly they know us, from 0 to 1. */
  lit: boolean;
  seen: number;
  near: boolean;
  /** How long we have lain still against the hatch. */
  holding: number;
  /** Seconds until the hatch would hold us again, after a hard knock. */
  thrown: number;
  shots: number;
  /** When the last of the guns went off, in seconds of this phase. */
  fired: number;
  /** From when on the warship comes back to the wreck, in seconds since we left: whatever pass it is on, it first goes on to the end of that. */
  back: number;
  /** Which way the warship goes by, how high up, and when it set out. */
  pass: { side: 1 | -1; line: number; from: number } | null;
  next: number;
  /** Which side it came from last. */
  side: 1 | -1;
  /** Seconds without a thumb. */
  idle: number;
}

/** Rows of wreckage, now on one side and now on the other, so that the way weaves and there is always something to wait behind. */
function wreckage(seed: number): Piece[] {
  const rng = createRng(mixSeed(seed, 77)), pieces: Piece[] = [], kinds: readonly PieceKind[] = ['ribs', 'bell', 'tank'], first = Math.floor(rng.next() * 3);
  let side = rng.next() < 0.5 ? 1 : -1;
  const lies = (): Pick<Piece, 'turn' | 'spin'> => ({ turn: rng.next() * TAU, spin: (rng.next() - 0.5) * 0.12 });
  for (let row = 0; row < 7; row += 1) {
    const y = -215 - row * 190 + (rng.next() - 0.5) * 30, r = 47 + rng.next() * 9, x = side * (26 + rng.next() * 44);
    pieces.push({ x, y, r, kind: kinds[(row + first) % 3] ?? 'ribs', ...lies() });
    // A smaller one where there is room to pass between the two.
    const across = -side * (118 + rng.next() * 44), small = 24 + rng.next() * 10;
    if (rng.next() < 0.75) pieces.push({ x: across, y: y + 40 + rng.next() * 50, r: small, kind: 'pebble', ...lies() });
    side = -side;
  }
  return pieces;
}

export function newRescue(seed: number, kindness: Kindness): Rescue {
  return {
    kindness, pieces: wreckage(seed), phase: 'fly', since: 0, time: 0, air: 1, ship: { x: 0, y: 0, heading: -Math.PI / 2, speed: 0 },
    guard: { x: 0, y: -9999, heading: 0, aim: Math.PI / 2, here: false, lamp: false }, lit: false, seen: 0, near: false, holding: 0, thrown: 0, shots: 0, fired: 0, back: 0, pass: null, next: PASS.first, side: (seed & 1) === 0 ? 1 : -1, idle: 0,
  };
}

/** Everything that stops the light: the wreckage, and the wreck itself for as long as there is one. */
export const blocksOf = (r: Rescue): readonly (Point & { readonly r: number })[] => (r.shots >= END.shots ? r.pieces : [...r.pieces, BOAT]);

/** Where the lamp hangs: under the bow. */
export const lampOf = ({ x, y, heading }: Warship): Point => ({ x: x + cos(heading) * PASS.bow, y: y + sin(heading) * PASS.bow });
/** How far a ray of the light gets. It lights the near side of whatever stops it, and so goes a little way in. */
export function reachOf(lamp: Point, heading: number, blocks: readonly (Point & { readonly r: number })[]): number {
  const dx = cos(heading), dy = sin(heading);
  let far: number = BEAM.reach;
  for (const { x, y, r } of blocks) {
    const ahead = (x - lamp.x) * dx + (y - lamp.y) * dy, off = (x - lamp.x) * dy - (y - lamp.y) * dx;
    if (ahead > 0 && off * off < r * r) far = Math.min(far, Math.max(0, ahead - Math.sqrt(r * r - off * off) + r * 0.35));
  }
  return far;
}
/** Whether the lamp shines on a place. */
export function isLit(r: Rescue, at: Point): boolean {
  if (!r.guard.lamp) return false;
  const lamp = lampOf(r.guard), heading = headingOf(at.y - lamp.y, at.x - lamp.x);
  return Math.abs(between(r.guard.aim, heading)) < BEAM.half && apart(lamp, at) < reachOf(lamp, heading, blocksOf(r));
}

/** The warship crosses above us in a flat curve and swings its lamp over what lies below. It turns round where nobody sees it. */
function patrol(r: Rescue, dt: number, events: RescueEvent[]): void {
  const { guard, ship } = r, ease = EASE[r.kindness];
  if (r.pass === null) {
    if (r.time < r.next) return;
    r.side = r.side === 1 ? -1 : 1;
    // It never comes so low that it would run into the wreck.
    r.pass = { side: r.side, line: Math.max(BOAT.y - 175, ship.y - PASS.above - 40), from: r.time };
    events.push('pass');
  }
  const { side, from } = r.pass, gone = r.time - from, x = -side * PASS.out + side * PASS.speed * gone, share = x / PASS.out;
  // It keeps ahead of whoever goes on below it, as far as it can.
  r.pass.line = Math.max(BOAT.y - 175, r.pass.line - Math.max(0, Math.min(PASS.rise * dt, r.pass.line - ship.y + PASS.above)));
  guard.here = Math.abs(x) <= PASS.out;
  const lights = Math.abs(x) <= PASS.lamp, first = lights && !guard.lamp;
  guard.lamp = lights;
  if (!guard.here) { r.pass = null; r.next = r.time + ease.gap; return; }
  guard.x = x;
  guard.y = r.pass.line - 24 * (1 - share * share);
  guard.heading = headingOf(48 * share * side / PASS.out, side);
  const lamp = lampOf(guard);
  // It searches where the way goes, not the empty sky to either side. What it has touched it follows, and a burning engine
  // in the open draws it, the more the harder it burns.
  const search = headingOf(PASS.above, -lamp.x * 0.75) + 0.52 * sin(gone * TAU / ease.swing + 0.6), us = headingOf(ship.y - lamp.y, ship.x - lamp.x);
  const drawn = r.lit ? 1 : apart(lamp, ship) < reachOf(lamp, us, blocksOf(r)) ? DRAWN * Math.max(0, ship.speed) / FASTEST : 0, wanted = search + between(search, us) * drawn, most = ease.turn * dt;
  guard.aim = first ? search : guard.aim + Math.max(-most, Math.min(most, between(guard.aim, wanted)));
}

const strength = (push: Point | null): number => (push === null ? 0 : Math.min(1, Math.sqrt(push.x * push.x + push.y * push.y)));
function steer(r: Rescue, push: Point | null, dt: number, events: RescueEvent[]): void {
  const { ship } = r, hard = strength(push), dock = { x: BOAT.x + DOCK.x, y: BOAT.y + DOCK.y }, left = apart(ship, dock);
  let wanted = 0;
  if (push !== null && hard > 0.08) {
    const off = between(ship.heading, headingOf(push.y, push.x)), most = TURNING * dt;
    ship.heading += Math.max(-most, Math.min(most, off));
    // It goes where its nose points, and so it waits with the power until it has turned.
    wanted = hard * FASTEST * Math.max(0, cos(off));
  }
  // Near the wreck everything goes more softly by itself, but whoever pushes with all their might still arrives too fast.
  if (r.phase === 'fly' && left < SOFTLY) wanted = Math.min(wanted, r.kindness === 0 && hard > SOFT ? 62 : GENTLE - 6);
  r.thrown = Math.max(0, r.thrown - dt);
  if (r.thrown > THROWN / 2) wanted = 0;
  ship.speed += (wanted - ship.speed) * Math.min(1, dt * (wanted > ship.speed ? 2.6 : 1.9));
  ship.x = Math.max(-SIDE, Math.min(SIDE, ship.x + cos(ship.heading) * ship.speed * dt));
  ship.y = Math.max(TOP, Math.min(60, ship.y + sin(ship.heading) * ship.speed * dt));
  for (const block of blocksOf(r)) {
    const boat = block === BOAT, room = (boat ? DOCK.y - 3 - HULL : block.r * 0.86) + HULL, off = apart(ship, block);
    if (off >= room || off === 0) continue;
    const nx = (ship.x - block.x) / off, ny = (ship.y - block.y) / off, into = -ship.speed * (cos(ship.heading) * nx + sin(ship.heading) * ny);
    ship.x = block.x + nx * room;
    ship.y = block.y + ny * room;
    // Wreckage gives way a little, and we slide along it. The wreck pushes back, so that nobody docks at full speed.
    if (boat && into > GENTLE) {
      events.push('hard');
      if (r.kindness === 0) { ship.speed = -80; r.thrown = THROWN; } else ship.speed *= -0.45;
    } else if (!boat && into > 50) { events.push('bump'); ship.speed *= 0.6; }
  }
}

/** One step on. `push` is where the thumb pushes, no longer than 1, or null while nobody touches. */
export function stepRescue(r: Rescue, push: Point | null, dt: number): RescueEvent[] {
  const events: RescueEvent[] = [], ease = EASE[r.kindness], { ship, guard } = r;
  const go = (phase: RescuePhase): void => { r.phase = phase; r.since = 0; };
  r.time += dt;
  r.since += dt;
  r.idle = push === null ? r.idle + dt : 0;
  if (r.phase === 'fly') {
    steer(r, push, dt, events);
    patrol(r, dt, events);
    const was = r.lit, dock = { x: BOAT.x + DOCK.x, y: BOAT.y + DOCK.y }, left = apart(ship, dock);
    r.lit = isLit(r, ship);
    if (r.lit !== was) events.push(r.lit ? 'seen' : 'hidden');
    // With the engine off we are only one more piece of wreckage, and they look twice.
    r.seen = Math.max(0, Math.min(r.kindness === 2 ? 0.9 : 1, r.seen + (r.lit ? dt / ease.eyes * (push === null ? 0.6 : 1) : -dt / 5)));
    r.air = Math.max(r.kindness === 2 ? 0.04 : 0, r.air - dt / ease.air);
    if (!r.near && left < NEAR) { r.near = true; events.push('near'); }
    const lies = left < 24 && ship.speed < GENTLE && (r.kindness > 0 || (r.thrown === 0 && strength(push) <= SOFT + (r.holding > 0 ? TREMBLES : 0)));
    if (lies) {
      if (r.holding === 0) events.push('held');
      r.holding += dt;
      // The hatch draws us in for the last bit, and turns our nose to it.
      ship.x += (dock.x - ship.x) * Math.min(1, dt * 5);
      ship.y += (dock.y - ship.y) * Math.min(1, dt * 5);
      ship.heading += between(ship.heading, -Math.PI / 2) * Math.min(1, dt * 6);
      ship.speed *= Math.max(0, 1 - dt * 6);
    } else r.holding = 0;
    if (r.holding >= HOLDS) { go('aboard'); r.lit = false; r.seen = 0; events.push('aboard'); }
    else if (r.seen >= 1) { go('lost'); events.push('caught'); }
    else if (r.air <= 0) { go('lost'); events.push('out'); }
  } else if (r.phase === 'aboard') {
    // Whoever goes by just now goes on, and sees nothing: we lie in the shadow of the wreck.
    if (r.pass !== null) patrol(r, dt, events);
    ship.x += (BOAT.x + DOCK.x - ship.x) * Math.min(1, dt * 5);
    ship.y += (BOAT.y + DOCK.y - ship.y) * Math.min(1, dt * 5);
    ship.heading += between(ship.heading, -Math.PI / 2) * Math.min(1, dt * 6);
    ship.speed = 0;
    if (r.since >= ABOARD) { go('away'); events.push('away'); }
  } else if (r.phase === 'away') leave(r, push, dt, events, go);
  else if (r.phase === 'lost') {
    ship.speed *= Math.max(0, 1 - dt * 2);
    if (!guard.here || r.seen < 1) return events;
    const lamp = lampOf(guard);
    guard.aim += between(guard.aim, headingOf(ship.y - lamp.y, ship.x - lamp.x)) * Math.min(1, dt * 5);
  }
  return events;
}

/** Which way to lean on the way out, so as to go round what lies ahead. */
function wayOut({ ship, pieces }: Rescue): number {
  const ahead = pieces.find((p) => p.y > ship.y && p.y - ship.y < p.r + 110 && Math.abs(p.x - ship.x) < p.r + 30);
  return ahead === undefined ? 0 : ahead.x > 0 ? -0.9 : 0.9;
}
/** The warship comes back, and its light finds the wreck. We are not in it any more. */
function leave(r: Rescue, push: Point | null, dt: number, events: RescueEvent[], go: (phase: RescuePhase) => void): void {
  if (r.pass !== null) { patrol(r, dt, events); r.back = r.since + END.turns; }
  const { guard, ship } = r, end = r.shots >= END.shots, t = r.since - r.back;
  // Whoever lets go, or stays to watch, is flown out of there.
  const flown = r.idle > 1.1 || (t > END.late - 2.2 && ship.y < BOAT.y + END.clear) || end;
  steer(r, flown ? { x: wayOut(r), y: 1 } : push, dt, events);
  if (t < 0) return;
  // It comes back from where it went.
  const share = Math.min(1, t / END.soon), left = (1 - share) * (1 - share), { side } = r;
  guard.here = true;
  guard.lamp = !end || r.since - r.fired < END.looks;
  // When there is nothing left to shoot at it puts its lamp out and goes on, the way it is pointing.
  const gone = end ? Math.max(0, r.since - r.fired - END.looks) : 0;
  guard.x = side * (70 + 260 * left - 45 * gone * gone);
  guard.y = BOAT.y - 150 - 30 * left + 2.7 * gone * gone;
  guard.heading = headingOf(0.24 * left + 0.06, -side);
  const lamp = lampOf(guard), wreck = headingOf(BOAT.y - lamp.y, BOAT.x - lamp.x), lost = Math.max(0, 1 - t / END.found);
  guard.aim = wreck + side * 0.9 * lost * cos(t * 2.1);
  if (t - dt < END.found && t >= END.found) events.push('found');
  const next = (r.shots === 0 ? r.back + END.soon : r.fired + END.apart);
  if (!end && r.since >= next && (r.shots > 0 || ship.y > BOAT.y + END.clear || t >= END.late)) {
    r.fired = r.since;
    r.shots += 1;
    events.push('shot');
    if (r.shots >= END.shots) events.push('burst');
  }
  if (end && r.since - r.fired >= END.after) { go('done'); events.push('done'); }
}
/** Seconds since the wreck burst, or null while it is whole. */
export const burstOf = (r: Rescue): number | null => (r.shots >= END.shots ? (r.phase === 'done' ? END.after : r.since - r.fired) : null);
