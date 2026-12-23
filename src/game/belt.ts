/** The belt map: rocks seen and unseen, scouts, settling and freight. Not built yet: only its place is here. */
import { count, list, shape, text } from './check';
import type { System } from './systems';

export interface BeltState {
  /** Rocks a scout has seen, by their id on the map. */
  scanned: number[];
  /** Places we have got to, for a contract that asks for one. */
  reached: string[];
}
export type BeltCommand = never;
export type BeltEvent = never;

export const belt: System = {
  slice: { name: 'belt', whole: shape<BeltState>({ scanned: list(count), reached: list(text) }) },
  start(state) { state.belt = { scanned: [], reached: [] }; },
  apply: () => false,
  step: () => undefined,
};
