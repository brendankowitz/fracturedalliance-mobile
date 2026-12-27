/** What is said about the orders with the wrong seal: from the day that they are found until the court is open. It is the same in both contracts that end there. */
import { DAY } from '@game/content';
import { colonyAt, type GameState } from '@game/state';
import type { Talk } from '../../../story/types';
import { ORDERS, WON } from '../../../story/tale/contract-5';
import { isFor, type TaleCall, type TaleReply, type TaleTalk } from '../../../story/tale/types';
import type { Call, Reply } from '../call';

type Known = TaleTalk & { readonly who: Call['who'] };
/** Everybody who speaks here has a name. */
const isKnown = (talk: TaleTalk): talk is Known => talk.who !== 'somebody';
/** One after another on the same line, each with a tap to go on. */
function chain(id: string, talks: readonly TaleTalk[]): Call | undefined {
  const [talk, ...rest] = talks.filter(isKnown);
  if (talk === undefined) return undefined;
  const { who, lines, look, plain, voiced } = talk, after = chain(`${id}+`, rest);
  return { id, who, lines, ...(look === undefined ? {} : { look }), ...(plain === undefined ? {} : { plain }), ...(voiced === undefined ? {} : { voiced }), replies: [{ text: 'Go on', then: [], ...(after === undefined ? {} : { after }) }] };
}
/** What each of the two ways into the court does. What is said to it waits until it has really been decided, which can be on our own sheet as well. */
function decides({ deed, likely }: TaleReply): Partial<Reply> {
  if (deed === 'ask-vex') return { then: [{ type: 'askCourt' }], ...(likely === undefined ? {} : { sure: likely }) };
  return deed === 'storm-vex' ? { opens: 'sure' } : {};
}
function toCall(call: TaleCall): Call | null {
  const said = chain(call.id, [call]), { id, odo, replies } = call;
  if (said === undefined) return null;
  // Odo waits until whoever it is has gone.
  const aside: readonly TaleTalk[] = odo === undefined ? [] : [{ who: 'odo', look: 'hiding', lines: [odo] }];
  return {
    ...said,
    replies: replies.map((reply) => {
      const after = reply.deed === undefined ? chain(`${id}+`, [...reply.after ?? [], ...aside]) : undefined;
      return { text: reply.text, then: [], ...(reply.likely === undefined ? {} : { likely: reply.likely }), ...decides(reply), ...(after === undefined ? {} : { after }) };
    }),
  };
}

/** Whether anything of ours is over the court. */
function areThere(state: GameState): boolean {
  const { storm: { rock }, barrage } = state;
  return rock !== null && (colonyAt(state, rock)?.ships.some(({ side }) => side === 'us') === true || barrage.salvos.some((salvo) => salvo.side === 'us' && salvo.rock === rock));
}
const WHEN: Readonly<Record<string, (state: GameState) => boolean>> = {
  '5a-orders': ({ storm, contract }) => storm.phase === 'choice' && contract === '5a',
  '5b-orders': ({ storm, contract }) => storm.phase === 'choice' && contract === '5b',
  '5-choose': ({ storm }) => storm.phase === 'choice',
  '5-appointment': ({ storm, tick }) => storm.phase === 'asked' && tick - storm.since >= DAY,
  '5-trouble': ({ storm, tick }) => storm.phase === 'asked' && tick - storm.since >= 5 * DAY,
  '5-stormed': (state) => state.storm.phase === 'guard' && areThere(state),
};
/** What Odo says once it is decided, however it was. */
function decided({ storm: { phase } }: GameState): Call | null {
  const deed = phase === 'asked' ? 'ask-vex' : phase === 'guard' ? 'storm-vex' : null;
  const said = deed === null ? undefined : ORDERS.flatMap(({ replies }) => replies).find((reply) => reply.deed === deed)?.after;
  return said === undefined ? null : chain(`5-${String(deed)}`, said) ?? null;
}
/** The next of them that nobody has heard. */
export function ordersCall(state: GameState, heard: readonly string[]): Call | null {
  const first = decided(state);
  if (first !== null && !heard.includes(first.id)) return first;
  const due = ORDERS.find(({ id }) => !heard.includes(id) && WHEN[id]?.(state) === true);
  return due === undefined ? null : toCall(due);
}
/** The last word on a contract that ended at the court. */
export function courtWord(state: GameState): Talk | null {
  const { tale, storm, contract } = state;
  if (tale === null || storm.phase !== 'read') return null;
  const { vex, elder, kept } = tale;
  return WON.filter(isKnown).find(({ only }) => isFor(only, { path: [contract], vex, elder, kept: kept.length })) ?? null;
}
