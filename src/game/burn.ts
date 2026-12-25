/** Asteroid engines, flying the rock, and ramming. The run itself is in ram.ts. */
import type { Point } from './board';
import { count, isRecord, list, number, orNull, shape } from './check';
import { applyMove, stepMove, wholeFlight, type Flight, type MoveCommand, type MoveEvent } from './move';
import { applyRun, askRun, stepRun, wholeRun, type RamCommand, type RamEvent, type Run } from './ram';
import type { Command, System } from './systems';

export interface BurnState {
  /** The ramming run under way. Nothing else on the belt moves until it is over. */
  run: Run | null;
  /** How hot each engine is, by its id. At 1 it breaks. */
  heat: Record<number, number>;
  /** Where Anvil is flying on the map, or null while it lies still. */
  flight: Flight | null;
  /** The last visit of the hauler that came to nothing, because we were under way. */
  skipped: number | null;
  /** Where on the map each raid on Anvil is going: to where it lay when they set off. */
  aims: (Point & { readonly id: number })[];
}
export type BurnCommand = RamCommand | MoveCommand;
export type BurnEvent = RamEvent | MoveEvent;
/** What can be done during a ramming run: fly it, and nothing else. */
export const flies = ({ type }: Command): boolean => type === 'steer' || type === 'overburn' || type === 'veer' || type === 'hurry' || type === 'home';

export const burn: System = {
  slice: {
    name: 'burn',
    whole: shape<BurnState>({
      run: wholeRun, heat: (value) => isRecord(value) && Object.values(value).every(number), flight: wholeFlight, skipped: orNull(count), aims: list(shape({ id: count, x: number, y: number })),
    }),
  },
  start(state) { state.burn = { run: null, heat: {}, flight: null, skipped: null, aims: [] }; },
  apply(state, command, events) {
    switch (command.type) {
      case 'ram': askRun(state, command.rock, events); return true;
      case 'fly': case 'halt': applyMove(state, command, events); return true;
      case 'steer': case 'overburn': case 'veer': case 'hurry': case 'home': if (state.burn.run !== null) applyRun(state, state.burn.run, command, events); return true;
      default: return false;
    }
  },
  step(state, events) { if (state.burn.run !== null) stepRun(state, state.burn.run, events); else stepMove(state, events); },
};
