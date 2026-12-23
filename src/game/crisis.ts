/** What arrives late and threatens everyone. Not built yet: only its place is here. */
import { one, shape } from './check';
import type { System } from './systems';

export interface CrisisState {
  now: 'caretakers' | 'tide' | 'recall' | null;
}
export type CrisisCommand = never;
export type CrisisEvent = never;

export const crisis: System = {
  slice: { name: 'crisis', whole: shape<CrisisState>({ now: one(null, 'caretakers', 'tide', 'recall') }) },
  start(state) { state.crisis = { now: null }; },
  apply: () => false,
  step: () => undefined,
};
