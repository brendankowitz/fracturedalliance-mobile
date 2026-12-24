/** Our flagship, and ships sent anywhere. Not built yet: hulls to choose, their parts, and fleets. */
import { count, list, one, shape, text } from './check';
import { HULL_NAMES, type Hull } from './hulls';
import type { System } from './systems';

/** Late Fee, which joins every fight. */
export interface Flagship { readonly hull: 'scout' | 'fighter' | 'bastion'; readonly scars: number; readonly medals: number }
export const PLAIN_FLAGSHIP: Flagship = { hull: 'scout', scars: 0, medals: 0 };

export interface FleetState {
  flagship: Flagship;
  /** Named ships we have destroyed. */
  sunk: string[];
}
export type FleetCommand = never;
export type FleetEvent = never;

/** What a fleet on the way carries, and the check for it in a save. */
export interface FleetLoad { readonly hulls: readonly Hull[] }
export const fleetLoad = shape<FleetLoad>({ hulls: list(one(...HULL_NAMES)) });

export const fleet: System = {
  slice: { name: 'fleet', whole: shape<FleetState>({ flagship: shape<Flagship>({ hull: one('scout', 'fighter', 'bastion'), scars: count, medals: count }), sunk: list(text) }) },
  start(state) { state.fleet = { flagship: PLAIN_FLAGSHIP, sunk: [] }; },
  carryIn(state, { flagship }) { state.fleet.flagship = flagship; },
  carryOut: ({ fleet: { flagship } }) => ({ flagship }),
  apply: () => false,
  step: () => undefined,
};
