/**
 * A trial of two rocks becoming one place: how they close in, and what a crooked or a fast arrival costs.
 * It is not part of the game's rules, and nothing here is saved. The same steps always lead to the same arrival.
 */
export type Mood = 'asked' | 'pushed';
export interface Landed {
  readonly speed: number;
  readonly off: number;
  /** Buildings that do not stand through it, on either side. */
  readonly ours: number;
  readonly theirs: number;
}
/** One of their boats that has to get over between the two rocks. `back` is one that turned round because we came too near. */
export interface Boat { readonly at: number; state: 'waiting' | 'crossing' | 'over' | 'back'; age: number }
export interface Approach {
  readonly mood: Mood;
  age: number;
  /** Steps of the board between the two edges. */
  gap: number;
  speed: number;
  /** Where the thumb wants us, and where so much stone is by now. */
  aim: number;
  x: number;
  drift: number;
  /** How hard we are pushed sideways just now, for the jets. */
  shove: number;
  /** How far the other rock is from where it would meet us straight. */
  theirs: number;
  theirDrift: number;
  /** The engines are held back. */
  held: boolean;
  /** Theirs, that want to cross in front of us. Only those who were asked still have any going our way. */
  readonly boats: Boat[];
  phase: 'closing' | 'pressing' | 'bridging' | 'resting';
  since: number;
  /** The thumb pushes, stone against stone: how hard by now, how much of it is done, and how hot the seam is. All but `pushing` go from 0 to 1. */
  pushing: boolean;
  push: number;
  worked: number;
  heat: number;
  /** Ledges that broke, and buildings that the heat has cost. */
  ledges: number;
  burnt: number;
  scorch: number;
  landed: Landed | null;
}

export const START = 460;
/** How far to each side we can go. */
export const SIDE = 92;
/** Up to this speed, and this far off, everything stays up. */
export const SLOW = 11, STRAIGHT = 14;
const FAST = 19, CREEP = 7.5;
/** Seconds that stone needs to come to rest against stone, and that the way across takes to be laid. Those who are pushed only move while they are pushed. */
export const PRESS = { asked: 4, pushed: 9 } as const, BRIDGE = 6;
/** How crooked they may stay. More than that slides back while they press. */
const KEPT = 26;
/** How far apart we are when each boat sets out, how long it takes to get over, and how much nearer we may come meanwhile. */
const BOATS = [335, 225, 108] as const, SPARE = 58;
export const CROSS = 6.5;
/** Where along the way a ledge holds everything up until it breaks. */
const LEDGES = [0.28, 0.58, 0.86] as const;
/** From this much heat on the seam says so, and at 1 whatever stands beside it goes, one building at a time and never more than so many. */
export const HOT = 0.7;
const SCORCH = 1.6, MOST_BURNT = 4;

export const newApproach = (mood: Mood): Approach => ({
  mood, age: 0, gap: START, speed: 11, aim: 0, x: 0, drift: 0, shove: 0, theirs: mood === 'asked' ? 58 : 40, theirDrift: 0, held: false,
  boats: mood === 'asked' ? BOATS.map((at) => ({ at, state: 'waiting', age: 0 })) : [],
  phase: 'closing', since: 0, pushing: false, push: 0, worked: 0, heat: 0, ledges: 0, burnt: 0, scorch: 0, landed: null,
});
/** How far they are out of line. More than 0 is to the right of us. */
export const offOf = (a: Approach): number => a.theirs - a.x;
export const isStraight = (a: Approach): boolean => Math.abs(offOf(a)) <= STRAIGHT;
/** The way that is done, from 0 to 1. */
export const wayOf = (a: Approach): number => 1 - a.gap / START;
/** The boat that is crossing just now. */
export const crossing = (a: Approach): Boat | undefined => a.boats.find(({ state }) => state === 'crossing');
/** How far the two have been pressed together, from 0 to 1. */
export const pressed = (a: Approach): number => (a.phase === 'closing' ? 0 : a.phase !== 'pressing' ? 1 : a.mood === 'pushed' ? a.worked : Math.min(1, a.since / PRESS.asked));

function arrive(a: Approach): Landed {
  const off = offOf(a), fast = Math.max(0, a.speed - SLOW) / (FAST - SLOW), crooked = Math.max(0, Math.abs(off) - STRAIGHT) / 50, cost = Math.min(5, Math.ceil(3 * fast + 2 * crooked));
  // Whoever is pushed has nobody at home to hold anything up.
  return { speed: a.speed, off, ours: cost, theirs: cost + (a.mood === 'pushed' ? 1 : 0) };
}

/** Their boats come and go in front of us. One that finds us too near turns round, and comes by the bridge later. */
function ferry(a: Approach, dt: number): void {
  for (const boat of a.boats) {
    if (boat.state === 'waiting' && a.gap <= boat.at) boat.state = 'crossing';
    if (boat.state !== 'crossing') { if (boat.state === 'back') boat.age += dt; continue; }
    boat.age += dt;
    if (boat.age >= CROSS) boat.state = 'over';
    // Past the middle it is quicker to go on.
    else if (a.gap < boat.at - SPARE && boat.age < CROSS * 0.55) { boat.state = 'back'; boat.age = 0; }
  }
}

function close(a: Approach, dt: number): void {
  const waits = a.held && crossing(a) !== undefined;
  // Both rocks hold back for a boat, and then they really stop.
  a.speed += ((waits ? 0 : a.held ? CREEP : FAST) - a.speed) * (1 - Math.exp(-dt / (waits ? 1.5 : a.held ? 3.4 : 5)));
  // A rock answers late, and never overshoots.
  a.shove = 1.7 * (a.aim - a.x) - 2.6 * a.drift;
  a.drift += a.shove * dt;
  a.x += a.drift * dt;
  // Those who were asked steer towards us. Those who were not try to get out of the way, until there is no more room for it.
  const wish = a.mood === 'asked' ? (a.x - a.theirs) / 34 : 7.4 * Math.cos(a.age * 0.17 + 0.5) * Math.min(1, a.gap / 90);
  a.theirDrift += (wish - a.theirDrift) * (1 - Math.exp(-dt / 1.5));
  a.theirs += a.theirDrift * dt;
  a.gap = Math.max(0, a.gap - a.speed * dt);
  ferry(a, dt);
  if (a.gap > 0) return;
  a.landed = arrive(a);
  a.phase = 'pressing';
  a.since = 0;
  a.held = false;
}

/** Stone against stone, as long as the thumb is down. It never slides back, and nobody can lose it: whoever does not let it rest only pays for that. */
function grind(a: Approach, dt: number): void {
  a.push += (Number(a.pushing) - a.push) * (1 - Math.exp(-dt / 0.45));
  const ledge = LEDGES[a.ledges], hard = ledge === undefined ? 0 : Math.max(0, 1 - Math.abs(ledge - a.worked) / 0.05);
  a.worked = Math.min(1, a.worked + (dt * a.push * (1 - 0.72 * hard)) / PRESS.pushed);
  if (ledge !== undefined && a.worked >= ledge) a.ledges += 1;
  a.heat = Math.max(0, Math.min(1, a.heat + dt * (0.27 * a.push - 0.42 * (1 - a.push))));
  a.scorch = a.heat < 1 ? 0 : a.scorch + dt;
  if (a.scorch < SCORCH || a.landed === null || a.burnt >= MOST_BURNT) return;
  a.scorch = 0;
  a.burnt += 1;
  // First one of theirs, then one of ours, and so on.
  a.landed = a.burnt % 2 === 1 ? { ...a.landed, theirs: a.landed.theirs + 1 } : { ...a.landed, ours: a.landed.ours + 1 };
}

export function advance(a: Approach, dt: number): void {
  a.age += dt;
  a.since += dt;
  if (a.phase === 'closing') { close(a, dt); return; }
  a.shove = 0;
  if (a.phase === 'pressing') {
    if (a.mood === 'pushed') grind(a, dt);
    // Whatever is too crooked slides back while they press: it begins slowly, ends slowly, and is done when they are.
    const from = a.landed?.off ?? 0, kept = Math.max(-KEPT, Math.min(KEPT, from)), p = pressed(a), back = (offOf(a) - (from + (kept - from) * p * p * (3 - 2 * p))) / 2;
    a.theirs -= back;
    a.x += back;
    if (p >= 1) { a.phase = 'bridging'; a.since = 0; a.pushing = false; }
  } else if (a.phase === 'bridging' && a.since >= BRIDGE) { a.phase = 'resting'; a.since = 0; }
}

/** Where the middle of the other rock lies from the middle of ours. Side by side, their edges run along one line. */
const APART = { asked: { x: 246, y: -154 }, pushed: { x: 214, y: -132 } } as const, TOUCH = { x: 246, y: -154 } as const;
/** The same once everything has come to rest. */
export function restOf(a: Approach): { readonly x: number; readonly y: number } {
  const { x, y } = APART[a.mood], off = Math.max(-KEPT, Math.min(KEPT, offOf(a)));
  return { x: x + off, y: y + off * 0.625 };
}
export function offsetOf(a: Approach): { readonly x: number; readonly y: number } {
  const p = pressed(a), q = p * p * (3 - 2 * p), rest = APART[a.mood], off = offOf(a);
  return { x: TOUCH.x + (rest.x - TOUCH.x) * q + off, y: TOUCH.y + (rest.y - TOUCH.y) * q + off * 0.625 - a.gap };
}
