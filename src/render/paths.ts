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

/** It rides a little up and down at the dock, by a clock that never starts anew. */
const ride = (tick: number): number => Math.sin((tick / 30) * 1.1) * 2.5;
/** Ticks for the light over the dock to come on and go out. */
const LIGHT = 24;
/** `moored` is 1 at the dock and 0 on its way, with a moment in between. */
export interface Berth extends Pose { readonly moored: number }
export function haulerPose(state: GameState, part: number): Berth | null {
  const { flight } = state.burn, now = state.tick + part;
  if (flight === null || now - flight.since >= DEPART) return berth(hauler(state), now, part);
  // It cannot land on a rock that takes off, so it turns away from wherever it was.
  const { since } = flight, met = hauler({ ...state, tick: since, burn: { ...state.burn, flight: null, skipped: null } }), at = berth(met, since, 0);
  if (at === null || met.docked || met.ticks > ARRIVE) return berth(hauler(state), now, part);
  const next = berth(met, since, 1) ?? at, keeps = DEPART / 3, p = (now - since) / DEPART;
  return { ...along(at, { x: at.x + (next.x - at.x) * keeps, y: at.y + (next.y - at.y) * keeps }, { x: 200, y: -290 }, { x: 390, y: -340 }, p), thrust: at.thrust + (1 - at.thrust) * Math.min(1, (now - since) / LIGHT), moored: 0 };
}
/** Where the hauler is by any clock. `now` only times how it rides at the dock. The way in only ever flattens out, and the way out only ever climbs. `low`: it comes and goes lower, because something is written across the sky. */
export function berth(clock: HaulerClock, now: number, part: number, low = false): Berth | null {
  const t = clock.ticks + part;
  if (clock.docked) { const moored = Math.min(1, t / LIGHT); return { x: DOCK.x, y: DOCK.y + ride(now) * moored, heading: 0, thrust: 0, moored }; }
  if (clock.ticks <= ARRIVE) {
    const p = Math.max(0, 1 - (clock.ticks - part) / ARRIVE), pose = low
      ? along({ x: -390, y: -240 }, { x: -260, y: -215 }, { x: -130, y: DOCK.y }, DOCK, easeOut(p))
      : along({ x: -340, y: -290 }, { x: -235, y: -244 }, { x: -130, y: DOCK.y }, DOCK, easeOut(p));
    // The engines die down as it slows.
    return { ...pose, thrust: (1 - p) ** 0.8, moored: 0 };
  }
  const left = clock.sinceLeft + part, p = left / DEPART;
  if (p >= 1) return null;
  const out = p ** 1.8, last = clock.turned === true ? 0 : Math.max(0, 1 - left / LIGHT), pose = low
    ? along(DOCK, { x: 120, y: DOCK.y }, { x: 240, y: -206 }, { x: 390, y: -250 }, out)
    : along(DOCK, { x: 120, y: DOCK.y }, { x: 240, y: -232 }, { x: 350, y: -296 }, out);
  return { ...pose, y: pose.y + ride(now) * last, thrust: Math.min(1, left / LIGHT), moored: last };
}

/** Where Odo waits. He comes on the first day, when he deals with this captain or in this belt, or else on the day that the contract says, and he stays. */
export const MOORING: Point = { x: -150, y: -118 };
const ODO_COMES = DAY * 1.2;
export function odoPose(state: GameState, part: number): Pose | null {
  const { guest } = contractOf(state), comes = odoBuys(state) || state.mode === 'quick' ? 0 : guest === undefined ? Infinity : (guest - 1) * DAY;
  if (state.tick < comes) return null;
  const t = state.tick - comes + part, p = t / ODO_COMES;
  const there = along({ x: -340, y: -20 }, { x: -290, y: -60 }, { x: -210, y: -100 }, MOORING, easeOut(Math.min(1, p)));
  return p < 1 ? there : { ...there, y: there.y + Math.sin(((t - ODO_COMES) / 30) * 0.9) * 2.5, thrust: 0 };
}

/** Days that the gunship takes to go by, behind the rock. */
const PASSES = 2.4;
export function gunshipPose(state: GameState, part: number): Pose | null {
  const { gunship } = contractOf(state), p = gunship === undefined ? -1 : (state.tick + part - (gunship - 1) * DAY) / (PASSES * DAY);
  return p < 0 || p > 1 ? null : { ...along({ x: 300, y: -96 }, { x: 110, y: -190 }, { x: -110, y: -190 }, { x: -300, y: -120 }, p), thrust: 0.55 };
}

/** The day on which the Elder's halls first shine in our sky. Odo calls about them that morning, so by then they do, and it takes them only a moment of the night before. In days. */
const HALLS = { day: 32, takes: 0.05 } as const;
/** How bright they are, in the two contracts in which everybody looks up at them. */
export function hallsLight({ tale, contract, tick }: GameState): number {
  if (tale === null || (contract !== '1' && contract !== '2')) return 0;
  return contract === '2' ? 1 : Math.max(0, Math.min(1, 1 + (tick / DAY - (HALLS.day - 1)) / HALLS.takes));
}

/** The Chelk ship that comes, stops, takes a picture and leaves. */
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

/** Odo's last visit, in seconds: from casting off to the shots, to the blow, and to the end of it. */
export const PARTING = { shots: [6.4, 7.2], hit: 7.6, /** After the blow nobody says anything for a while. */ said: 11, over: 14.5 } as const;
