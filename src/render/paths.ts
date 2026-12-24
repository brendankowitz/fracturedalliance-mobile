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

export const haulerPose = (state: GameState, part: number): Pose | null => berth(hauler(state), state.tick, part);
/** The same for any clock, at a tick. `low`: it comes and goes lower, because something is written across the sky. */
export function berth(clock: HaulerClock, tick: number, part: number, low = false): Pose | null {
  if (clock.docked) {
    const t = (tick + part) / 30;
    return { x: DOCK.x, y: DOCK.y + Math.sin(t * 1.1) * 2.5, heading: 0, thrust: 0 };
  }
  if (clock.ticks <= ARRIVE) return along({ x: low ? -390 : -330, y: low ? -240 : -330 }, { x: -230, y: low ? -240 : -330 }, { x: -130, y: DOCK.y }, DOCK, easeOut(1 - (clock.ticks - part) / ARRIVE));
  const p = (clock.sinceLeft + part) / DEPART;
  return p < 1 ? along(DOCK, { x: 110, y: DOCK.y }, { x: 230, y: low ? -205 : -260 }, { x: low ? 390 : 330, y: low ? -250 : -400 }, p ** 1.8) : null;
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
