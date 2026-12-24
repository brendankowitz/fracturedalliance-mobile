/** What goes from one contract to the next. The profile keeps it in between, and never looks inside a run for it. */
import type { Rival } from '../story/types';
import type { Flagship } from './fleet';
import type { GameState } from './state';
import { SYSTEMS } from './systems';

export interface Carry {
  /** Null when a charter begins: then the rules say how far each rival trusts us. */
  readonly trust: Readonly<Record<Rival, number>> | null;
  /** Trust lost by destroying something, and not yet won back. */
  readonly grudge: Readonly<Record<Rival, number>>;
  /** Whom we stood against when both the Elder and Odo called. */
  readonly refused: 'hollum' | 'grund' | null;
  readonly flagship: Flagship;
  /** Craters made on Anvil, beyond those it always had. */
  readonly craters: readonly number[];
  readonly unlocks: readonly string[];
  /** How many hints about the truth have been heard. */
  readonly hints: number;
}

/** What a contract leaves behind, by asking each system for its part. */
export function carryFrom(state: GameState, before: Carry): Carry {
  return SYSTEMS.reduce((carry, system) => ({ ...carry, ...system.carryOut?.(state) }), before);
}
