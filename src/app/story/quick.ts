/** Who calls in the open belt: Vex, with a demand. Every word comes from src/story. */
import type { GameState } from '@game/state';
import { PEOPLE } from '../../story/people';
import type { Effect, Reply as Written } from '../../story/types';
import { toCall, type Call } from './call';

/** Nobody keeps count of trust here, so nothing may be said of it. */
const untrusting = ({ likely, effects = [], ...reply }: Written): Written =>
  ({ ...reply, effects: effects.filter((effect: Effect) => !('trust' in effect)), ...(likely === undefined ? {} : { likely: likely.replace(/ Vex trusts us more\./, ' No raid.').replace(/^Costs 1 trust with Vex, and brings/, 'Brings') }) });

export function quickCall(state: GameState): Call | null {
  const demand = PEOPLE.kryll.demands.find(({ id }) => id === state.quick.call);
  if (demand === undefined) return null;
  return toCall(state, { id: demand.id, who: PEOPLE.kryll.speaker, lines: demand.lines, replies: [demand.meet, demand.refuse].map(untrusting) }, { close: () => [{ type: 'answered' }] });
}
