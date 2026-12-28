/** Who calls in the open belt: Vex, with a demand. Every word comes from src/story. */
import type { Scenario } from '@game/rules';
import type { GameState } from '@game/state';
import { NEW_TALE, type Tale } from '@game/tale';
import { LEFT_BY } from '@progress/profile';
import { PEOPLE } from '../../story/people';
import type { Effect, Reply as Written } from '../../story/types';
import { toCall, type Call, type Charter } from './call';
import { taleWords } from './told';

/** Nobody keeps count of trust here, so nothing may be said of it. */
const untrusting = ({ likely, effects = [], ...reply }: Written): Written =>
  ({ ...reply, effects: effects.filter((effect: Effect) => !('trust' in effect)), ...(likely === undefined ? {} : { likely: likely.replace(/ Vex trusts us more\./, ' No raid.').replace(/^Costs 1 trust with Vex, and brings/, 'Brings') }) });

/** A belt does not know which charter it comes from, unless that is still the last one. Otherwise it is as if both had been forced: those write, and what they write is never wrong. */
const FORCED: Tale = { ...NEW_TALE, vex: 'stormed', elder: 'pushed' };
/** Whoever rings as a belt after the new story begins. After that the glass stays dark. */
function firstCall(state: GameState, scenario: Scenario, { path, tale, ended }: Charter): Call | null {
  const end = LEFT_BY[scenario], { TALE_ENDINGS, isFor } = taleWords(), { vex, elder, kept } = ended === end && tale != null ? tale : FORCED;
  const calls = TALE_ENDINGS[end].belt.calls.filter(({ only }) => isFor(only, { path, guest: true, vex, elder, kept: kept.length, heard: [] })), n = state.seed % calls.length, talk = calls[n];
  if (talk === undefined || state.quick.demands > 0) return null;
  return { ...toCall(state, { id: `belt-${scenario}-${n}`, replies: [{ text: 'Goodbye' }], ...talk, who: talk.who === 'somebody' ? 'crew' : talk.who }, { close: () => [{ type: 'answered' }] }), ...(talk.look === undefined ? {} : { look: talk.look }) };
}

export function quickCall(state: GameState, charter: Charter): Call | null {
  const { scenario } = state.quick;
  if (scenario !== null) return firstCall(state, scenario, charter);
  const demand = PEOPLE.kryll.demands.find(({ id }) => id === state.quick.call);
  if (demand === undefined) return null;
  return toCall(state, { id: demand.id, who: PEOPLE.kryll.speaker, lines: demand.lines, replies: [demand.meet, demand.refuse].map(untrusting) }, { close: () => [{ type: 'answered' }] });
}
