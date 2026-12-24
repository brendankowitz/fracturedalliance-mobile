/**
 * How the big ships come and go. Each path is a curve, and the ship always faces along it, so
 * nothing ever slides sideways or backs out.
 */
import { FLAT, type Point } from '@game/board';
import { contractOf, type GameState } from '@game/state';
import { DAY } from '@game/content';
import { hauler, odoBuys, type HaulerClock } from '@game/trade';

export interface Pose extends Point { readonly heading: number; readonly thrust: number }

/** A cubic curve from a to d, with the heading it is flown at. Points are in the picture. */
export function along(a: Point, b: Point, c: Point, d: Point, p: number): Pose {
  const q = Math.max(0, Math.min(1, p)), u = 1 - q;
  const mix = (k: 'x' | 'y'): number => u ** 3 * a[k] + 3 * u * u * q * b[k] + 3 * u * q * q * c[k] + q ** 3 * d[k];
  const slope = (k: 'x' | 'y'): number => 3 * u * u * (b[k] - a[k]) + 6 * u * q * (c[k] - b[k]) + 3 * q * q * (d[k] - c[k]);
  return { x: mix('x'), y: mix('y'), heading: Math.atan2(slope('y') / FLAT, slope('x')), thrust: 1 };
}

export const DOCK: Point = { x: 8, y: -196 };
export const ARRIVE = DAY * 0.9, DEPART = DAY * 0.8;
const easeOut = (p: number): number => 1 - (1 - p) ** 2.2;

/** It rides a little up and down at the dock, starting from rest. */
const ride = (ticks: number): number => Math.sin((ticks / 30) * 1.1) * 2.5;
/** Ticks for the light over the dock to come on and go out. */
const LIGHT = 24;
/** `moored` is 1 at the dock and 0 on its way, with a moment in between. */
export interface Berth extends Pose { readonly moored: number }
export const haulerPose = (state: GameState, part: number): Berth | null => berth(hauler(state), state.rules.haulerStays * DAY, part);
/** Where the hauler is by any clock that has it stay so many ticks. The way in only ever flattens out, and the way out only ever climbs. `low`: it comes and goes lower, because something is written across the sky. */
export function berth(clock: HaulerClock, stays: number, part: number, low = false): Berth | null {
  const t = clock.ticks + part;
  if (clock.docked) return { x: DOCK.x, y: DOCK.y + ride(t), heading: 0, thrust: 0, moored: Math.min(1, t / LIGHT) };
  if (clock.ticks <= ARRIVE) {
    const p = Math.max(0, 1 - (clock.ticks - part) / ARRIVE), pose = low
      ? along({ x: -390, y: -240 }, { x: -260, y: -215 }, { x: -130, y: DOCK.y }, DOCK, easeOut(p))
      : along({ x: -340, y: -290 }, { x: -235, y: -244 }, { x: -130, y: DOCK.y }, DOCK, easeOut(p));
    // The engines die down as it slows.
    return { ...pose, thrust: (1 - p) ** 0.8, moored: 0 };
  }
  const left = clock.sinceLeft + part, p = left / DEPART;
  if (p >= 1) return null;
  const out = p ** 1.8, last = Math.max(0, 1 - left / LIGHT), pose = low
    ? along(DOCK, { x: 120, y: DOCK.y }, { x: 240, y: -206 }, { x: 390, y: -250 }, out)
    : along(DOCK, { x: 120, y: DOCK.y }, { x: 240, y: -232 }, { x: 350, y: -296 }, out);
  return { ...pose, y: pose.y + ride(stays + left) * last, thrust: Math.min(1, left / LIGHT), moored: last };
}

/** Where Odo waits, when he deals with this captain or in this belt. He comes on the first day, and stays. */
export const MOORING: Point = { x: -150, y: -118 };
const ODO_COMES = DAY * 1.2;
export function odoPose(state: GameState, part: number): Pose | null {
  if (!odoBuys(state) && state.mode !== 'quick') return null;
  const t = state.tick + part, p = t / ODO_COMES;
  const there = along({ x: -340, y: -20 }, { x: -290, y: -60 }, { x: -210, y: -100 }, MOORING, easeOut(Math.min(1, p)));
  return p < 1 ? there : { ...there, y: there.y + Math.sin(((t - ODO_COMES) / 30) * 0.9) * 2.5, thrust: 0 };
}

/** The Kryll ship that comes, stops, takes a picture and leaves. */
export const FLYBY = { arrive: 110, wait: 60, leave: 100 } as const;
export function flybyPose(state: GameState, part: number): (Pose & { readonly flash: boolean }) | null {
  const day = contractOf(state).flyby;
  if (day === undefined) return null;
  const t = state.tick + part - (day - 1) * DAY, stop: Point = { x: 60, y: -150 };
  if (t < 0 || t > FLYBY.arrive + FLYBY.wait + FLYBY.leave) return null;
  if (t < FLYBY.arrive) return { ...along({ x: 340, y: -330 }, { x: 250, y: -290 }, { x: 160, y: -200 }, stop, easeOut(t / FLYBY.arrive)), flash: false };
  if (t < FLYBY.arrive + FLYBY.wait) {
    const w = t - FLYBY.arrive;
    return { ...along({ x: 340, y: -330 }, { x: 250, y: -290 }, { x: 160, y: -200 }, stop, 1), thrust: 0, flash: w > 26 && w < 32 };
  }
  const p = ((t - FLYBY.arrive - FLYBY.wait) / FLYBY.leave) ** 1.9;
  return { ...along(stop, { x: -20, y: -108 }, { x: -170, y: -110 }, { x: -340, y: -300 }, p), flash: false };
}
