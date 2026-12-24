/** Silos, warheads and strikes. Not built yet: only its place is here. */
import { count, list, one, shape } from './check';
import type { System } from './systems';

export interface BarrageState {
  /** The most buildings one barrage has flattened. */
  best: number;
}
export const WARHEADS = ['blast', 'scatter', 'burner', 'breaker', 'decoy'] as const;
export type Warhead = (typeof WARHEADS)[number];
/** What a strike on the way carries, and the check for it in a save. */
export interface MissilesLoad { readonly shots: readonly { readonly warhead: Warhead; readonly cell: number }[] }
export const missilesLoad = shape<MissilesLoad>({ shots: list(shape<MissilesLoad['shots'][number]>({ warhead: one(...WARHEADS), cell: count })) });

export type BarrageCommand = never;
export type BarrageEvent = never;

export const barrage: System = {
  slice: { name: 'barrage', whole: shape<BarrageState>({ best: count }) },
  start(state) { state.barrage = { best: 0 }; },
  apply: () => false,
  step: () => undefined,
};
