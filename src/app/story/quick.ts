/** Who calls in the open belt: Vex with a demand, and the crew with a find. Every word comes from src/story. */
import { findHere } from '@game/quick';
import type { GameState } from '@game/state';
import { PEOPLE } from '../../story/people';
import type { Effect, Reply as Written } from '../../story/types';
import { toCall, type Call } from './call';

/** Nobody keeps count of trust here, so nothing may be said of it. */
const untrusting = ({ likely, effects = [], ...reply }: Written): Written =>
  ({ ...reply, effects: effects.filter((effect: Effect) => !('trust' in effect)), ...(likely === undefined ? {} : { likely: likely.replace(/ Vex trusts us more\./, ' No raid.').replace(/^Costs 1 trust with Vex, and brings/, 'Brings') }) });

export function quickCall(state: GameState): Call | null {
  const { call } = state.quick;
  if (call === null) return null;
  const find = findHere(call), demand = PEOPLE.kryll.demands.find(({ id }) => id === call);
  if (find !== undefined) {
    const { replies, ...rest } = toCall({ id: call, who: 'crew', when: '', lines: find.lines, replies: find.choices });
    return {
      ...rest, picture: { art: find.art, title: find.title },
      replies: replies.map((reply, n) => { const next = find.choices[n]?.next; return { ...reply, then: [...reply.then, { type: 'answered', ...(next === undefined ? {} : { next }) }] }; }),
    };
  }
  if (demand === undefined) return null;
  const { replies, ...rest } = toCall({ id: call, who: PEOPLE.kryll.speaker, when: '', lines: demand.lines, replies: [demand.meet, demand.refuse].map(untrusting) });
  return { ...rest, replies: replies.map((reply) => ({ ...reply, then: [...reply.then, { type: 'answered' }] })) };
}
