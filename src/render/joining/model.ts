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
  phase: 'closing' | 'pressing' | 'bridging' | 'resting';
  since: number;
  landed: Landed | null;
}

export const START = 460;
/** How far to each side we can go. */
export const SIDE = 92;
/** Up to this speed, and this far off, everything stays up. */
export const SLOW = 11, STRAIGHT = 14;
const FAST = 19, CREEP = 7.5;
/** Seconds that stone needs to come to rest against stone, and that the way across takes to be laid. */
export const PRESS = { asked: 4, pushed: 11 } as const, BRIDGE = 6;
/** How crooked they may stay. More than that slides back while they press. */
const KEPT = 26;

export const newApproach = (mood: Mood): Approach => ({
  mood, age: 0, gap: START, speed: 11, aim: 0, x: 0, drift: 0, shove: 0, theirs: mood === 'asked' ? 58 : 40, theirDrift: 0, held: false, phase: 'closing', since: 0, landed: null,
});
/** How far they are out of line. More than 0 is to the right of us. */
export const offOf = (a: Approach): number => a.theirs - a.x;
export const isStraight = (a: Approach): boolean => Math.abs(offOf(a)) <= STRAIGHT;
/** The way that is done, from 0 to 1. */
export const wayOf = (a: Approach): number => 1 - a.gap / START;

function arrive(a: Approach): Landed {
  const off = offOf(a), fast = Math.max(0, a.speed - SLOW) / (FAST - SLOW), crooked = Math.max(0, Math.abs(off) - STRAIGHT) / 50, cost = Math.min(5, Math.ceil(3 * fast + 2 * crooked));
  // Whoever is pushed has nobody at home to hold anything up.
  return { speed: a.speed, off, ours: cost, theirs: cost + (a.mood === 'pushed' ? 2 : 0) };
}

export function advance(a: Approach, dt: number): void {
  a.age += dt;
  a.since += dt;
  if (a.phase === 'closing') {
    a.speed += ((a.held ? CREEP : FAST) - a.speed) * (1 - Math.exp(-dt / (a.held ? 3.4 : 5)));
    // A rock answers late, and never overshoots.
    a.shove = 1.7 * (a.aim - a.x) - 2.6 * a.drift;
    a.drift += a.shove * dt;
    a.x += a.drift * dt;
    // Those who were asked steer towards us. Those who were not try to get out of the way, until there is no more room for it.
    const wish = a.mood === 'asked' ? (a.x - a.theirs) / 34 : 7.4 * Math.cos(a.age * 0.17 + 0.5) * Math.min(1, a.gap / 90);
    a.theirDrift += (wish - a.theirDrift) * (1 - Math.exp(-dt / 1.5));
    a.theirs += a.theirDrift * dt;
    a.gap = Math.max(0, a.gap - a.speed * dt);
    if (a.gap > 0) return;
    a.landed = arrive(a);
    a.phase = 'pressing';
    a.since = 0;
    a.held = false;
    return;
  }
  a.shove = 0;
  if (a.phase === 'pressing') {
    // Whatever is too crooked slides back while they press: it begins slowly, ends slowly, and is done when they are.
    const from = a.landed?.off ?? 0, kept = Math.max(-KEPT, Math.min(KEPT, from)), p = Math.min(1, a.since / PRESS[a.mood]), back = (offOf(a) - (from + (kept - from) * p * p * (3 - 2 * p))) / 2;
    a.theirs -= back;
    a.x += back;
    if (a.since >= PRESS[a.mood]) { a.phase = 'bridging'; a.since = 0; }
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
  const p = a.phase === 'closing' ? 0 : a.phase === 'pressing' ? Math.min(1, a.since / PRESS[a.mood]) : 1, q = p * p * (3 - 2 * p), rest = APART[a.mood], off = offOf(a);
  return { x: TOUCH.x + (rest.x - TOUCH.x) * q + off, y: TOUCH.y + (rest.y - TOUCH.y) * q + off * 0.625 - a.gap };
}
