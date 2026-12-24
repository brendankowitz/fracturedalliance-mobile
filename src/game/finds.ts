/** Strange things that scouts turn up. What they say and do is in src/story/finds.ts. Not built yet: only its place is here. */
import { list, orNull, shape, text } from './check';
import type { System } from './systems';

export interface FindsState {
  /** The find that waits for a choice, by its id. */
  open: string | null;
  seen: string[];
  /** What finds have unlocked for good, in this contract or before it. */
  unlocks: string[];
}
export type FindsCommand = never;
export type FindsEvent = never;

export const finds: System = {
  slice: { name: 'finds', whole: shape<FindsState>({ open: orNull(text), seen: list(text), unlocks: list(text) }) },
  start(state) { state.finds = { open: null, seen: [], unlocks: [] }; },
  carryIn(state, { unlocks }) { state.finds.unlocks = [...unlocks]; },
  carryOut: ({ finds: { unlocks } }) => ({ unlocks: [...unlocks] }),
  apply: () => false,
  step: () => undefined,
};
