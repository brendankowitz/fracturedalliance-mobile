/** Asteroid engines, flying the rock, and ramming. The run itself is in ram.ts. */
import { isRecord, number, shape } from './check';
import { applyRun, beginRun, stepRun, wholeRun, type RamCommand, type RamEvent, type Run } from './ram';
import type { System } from './systems';

export interface BurnState {
  /** The ramming run under way. Nothing else on the belt moves until it is over. */
  run: Run | null;
  /** How hot each engine is, by its id. At 1 it breaks. */
  heat: Record<number, number>;
}
export type BurnCommand = RamCommand;
export type BurnEvent = RamEvent;

export const burn: System = {
  slice: { name: 'burn', whole: shape<BurnState>({ run: wholeRun, heat: (value) => isRecord(value) && Object.values(value).every(number) }) },
  start(state) { state.burn = { run: null, heat: {} }; },
  apply(state, command, events) {
    if (command.type === 'ram') { beginRun(state, command.rock, events); return true; }
    if (command.type !== 'steer' && command.type !== 'overburn' && command.type !== 'veer' && command.type !== 'hurry' && command.type !== 'home') return false;
    if (state.burn.run !== null) applyRun(state, state.burn.run, command, events);
    return true;
  },
  step(state, events) { if (state.burn.run !== null) stepRun(state, state.burn.run, events); },
};
