/** The open belt: haulers that ask for more each time, and end the game after three misses. Not built yet: only its place is here. */
import { count, shape } from './check';
import type { System } from './systems';

export interface QuickState {
  filled: number;
  missed: number;
}
export type QuickCommand = never;
export type QuickEvent = never;

export const quick: System = {
  slice: { name: 'quick', whole: shape<QuickState>({ filled: count, missed: count }) },
  start(state) { state.quick = { filled: 0, missed: 0 }; },
  apply: () => false,
  step: () => undefined,
};
