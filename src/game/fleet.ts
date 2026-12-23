/** Hulls, their parts, and ships sent anywhere. Not built yet: only its place is here. */
import { list, shape, text } from './check';
import type { System } from './systems';

export interface FleetState {
  /** Named ships we have destroyed. */
  sunk: string[];
}
export type FleetCommand = never;
export type FleetEvent = never;

export const fleet: System = {
  slice: { name: 'fleet', whole: shape<FleetState>({ sunk: list(text) }) },
  start(state) { state.fleet = { sunk: [] }; },
  apply: () => false,
  step: () => undefined,
};
