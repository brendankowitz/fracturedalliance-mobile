/** Who calls in the open belt: Vex, with a demand. Every word comes from src/story. */
import { DAY } from '@game/content';
import type { Scenario } from '@game/rules';
import type { GameState } from '@game/state';
import { LEFT_BY } from '@progress/profile';
import { PEOPLE } from '../../story/people';
import type { Effect, Reply as Written } from '../../story/types';
import { toCall, type Call } from './call';
import { taleWords } from './told';

/** Nobody keeps count of trust here, so nothing may be said of it. */
const untrusting = ({ likely, effects = [], ...reply }: Written): Written =>
  ({ ...reply, effects: effects.filter((effect: Effect) => !('trust' in effect)), ...(likely === undefined ? {} : { likely: likely.replace(/ Vex trusts us more\./, ' No raid.').replace(/^Costs 1 trust with Vex, and brings/, 'Brings') }) });

/** Days between the calls of a belt after the new story. */
const APART = 2;
/** After its last call the glass stays dark. */
function lastCalls(state: GameState, scenario: Scenario): Call | null {
  const { demands } = state.quick, talk = taleWords().TALE_ENDINGS[LEFT_BY[scenario]].belt.calls[demands];
  if (talk === undefined || state.tick < demands * APART * DAY) return null;
  return { ...toCall(state, { id: `belt-${scenario}-${demands}`, replies: [{ text: 'Goodbye' }], ...talk, who: talk.who === 'somebody' ? 'crew' : talk.who }, { close: () => [{ type: 'answered' }] }), ...(talk.look === undefined ? {} : { look: talk.look }) };
}

export function quickCall(state: GameState): Call | null {
  const { scenario } = state.quick;
  if (scenario !== null) return lastCalls(state, scenario);
  const demand = PEOPLE.kryll.demands.find(({ id }) => id === state.quick.call);
  if (demand === undefined) return null;
  return toCall(state, { id: demand.id, who: PEOPLE.kryll.speaker, lines: demand.lines, replies: [demand.meet, demand.refuse].map(untrusting) }, { close: () => [{ type: 'answered' }] });
}
