/** Trust, truces, demands, standing deals and agents. Not built yet: only its place is here. */
import { list, one, shape, upTo } from './check';
import type { Rival } from './state';
import type { System } from './systems';

export interface RelationsState {
  /** From 0 to 5. */
  trust: Record<Rival, number>;
  /** Rivals whose command we have broken. */
  broken: Rival[];
}
export type RelationsCommand = never;
export type RelationsEvent = never;

const trust = upTo(5);
export const relations: System = {
  slice: {
    name: 'relations',
    whole: shape<RelationsState>({ trust: shape<RelationsState['trust']>({ kryll: trust, hollum: trust, grund: trust }), broken: list(one('kryll', 'hollum', 'grund')) }),
  },
  start(state) {
    const { trustKryll, trustHollum, trustGrund } = state.rules;
    state.relations = { trust: { kryll: trustKryll, hollum: trustHollum, grund: trustGrund }, broken: [] };
  },
  apply: () => false,
  step: () => undefined,
};
