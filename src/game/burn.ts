/** Asteroid engines, flying the rock, and ramming. Not built yet: only its place is here. */
import { flag, shape } from './check';
import type { System } from './systems';

export interface BurnState {
  underWay: boolean;
}
export type BurnCommand = never;
export type BurnEvent = never;

export const burn: System = {
  slice: { name: 'burn', whole: shape<BurnState>({ underWay: flag }) },
  start(state) { state.burn = { underWay: false }; },
  apply: () => false,
  step: () => undefined,
};
