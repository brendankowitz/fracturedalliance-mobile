/** Every hull there is, ours and theirs. The numbers here are balance, and nothing else repeats one. */
import type { Point } from './board';
import { TICKS_PER_SECOND } from './content';
import type { GameState, Ship, Side } from './state';

const PER_TICK = 1 / TICKS_PER_SECOND;

export interface HullStats {
  readonly hp: number;
  /** Ground units a second. */
  readonly speed: number;
  /** Radians a tick. */
  readonly turn: number;
  readonly range: number;
  /** How far off its nose a target may be when it fires. */
  readonly aim: number;
  /** Ticks between two shots at a ship. */
  readonly every: number;
  /** What one shot takes off a ship. A building hit is always one hit. */
  readonly damage: number;
}

export const HULLS = {
  /** Whoever sends it. What it looks like follows from its side. */
  raider: { hp: 10, speed: 84, turn: 1.7 * PER_TICK, range: 100, aim: 0.16, every: 16, damage: 1 },
  scout: { hp: 1, speed: 118, turn: 2.4 * PER_TICK, range: 125, aim: 0.3, every: 16, damage: 1 },
  // These two have yet to fly in a contract, so their numbers are only a start.
  fighter: { hp: 10, speed: 104, turn: 2.1 * PER_TICK, range: 125, aim: 0.24, every: 12, damage: 1 },
  bastion: { hp: 34, speed: 56, turn: 1.1 * PER_TICK, range: 140, aim: 0.3, every: 10, damage: 1 },
} as const satisfies Readonly<Record<string, HullStats>>;
export type Hull = keyof typeof HULLS;
export const HULL_NAMES = Object.keys(HULLS) as readonly Hull[];

/** Puts a ship together. Only the caller decides which rock it flies over. */
export function newShip(state: GameState, side: Side, hull: Hull, { x, y, heading }: Point & { readonly heading: number }, volleys = 0, target: number | null = null): Ship {
  const { hp, speed } = HULLS[hull], ours = side === 'us', id = state.nextId;
  state.nextId += 1;
  return {
    id, side, hull, flagship: false, x, y, heading, volleys, target, mode: 'attack', cool: 0, coast: 0,
    speed: speed * (ours ? state.rules.shipSpeed : 1), hp: hp * (ours ? state.rules.shipHull : 1),
  };
}
