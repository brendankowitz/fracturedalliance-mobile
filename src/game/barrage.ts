/** Silos, warheads and strikes. Not built yet: only its place is here. */
import { count, shape } from './check';
import type { System } from './systems';

export interface BarrageState {
  /** The most buildings one barrage has flattened. */
  best: number;
}
export type BarrageCommand = never;
export type BarrageEvent = never;

export const barrage: System = {
  slice: { name: 'barrage', whole: shape<BarrageState>({ best: count }) },
  start(state) { state.barrage = { best: 0 }; },
  apply: () => false,
  step: () => undefined,
};
