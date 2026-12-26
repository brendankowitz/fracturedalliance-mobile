/** The dark: over a rock that nobody lives on, and at dusk behind the title. */
import { pieceOf } from '@game/pieces';
import type { Colony, GameState } from '@game/state';
import { motion } from './motion';

/** What it does to the light on the ground, and to the sky. */
export const DUSK = { ground: [0x74, 0x72, 0xa8], sky: [0x8a, 0x6c, 0x9c] } as const;
export const dim = (by: readonly [number, number, number], dusk: number): number => by.reduce((tint, full) => tint * 256 + Math.round(255 + (full - 255) * dusk), 0);

/** Whoever was pushed has left, and their rock stays dark until somebody new moves in. */
export const isDark = (state: GameState, { rock, owner, people }: Colony): boolean => owner === 'us' && people === 0 && pieceOf(state, rock)?.how === 'pushed';

/** Seconds until the lamps are on again. */
const WAKES = 3.5;
export class Gloom {
  #now: number;
  constructor(dark: boolean) { this.#now = Number(dark); }
  /** From 0, by day, to 1. */
  update(dark: boolean, dt: number): number {
    const to = Number(dark), step = motion.calm ? 1 : dt / WAKES;
    this.#now = to > this.#now ? Math.min(to, this.#now + step) : Math.max(to, this.#now - step);
    return this.#now;
  }
  get now(): number { return this.#now; }
}
