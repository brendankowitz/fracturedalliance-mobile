/**
 * Calls that rivals make of their own accord: demands, orders, truces and warnings. They wait under Comms until the
 * player opens them. Their words are in src/story/people.ts. What the replies here say is only what the game will do.
 */
import { DAY, ORE } from '@game/content';
import { haulerPays, newestOf, orderIn, type Order } from '@game/orders';
import { atPeace, bondOf, firstCall, ifMet, MOST_TRUST, shipsIfMet, TRUCE, type Waiting } from '@game/relations';
import { dayOf, type GameState, type Rival } from '@game/state';
import { FETCHED } from '@progress/profile';
import type { Situation } from '../../story/people';
import type { TaleSpeaker as Speaker } from '../../story/tale/types';
import type { Reply as Written } from '../../story/types';
import { days } from '../tells/words';
import { toCall, type Call, type Reply } from './call';
import { taleWords } from './told';
import { hides, peopleOf, shortOf } from './who';

export const atStart = (words: string): string => words.charAt(0).toUpperCase() + words.slice(1);

/** Whether somebody's command is broken. They do not ring any more, not even in the story. */
export const isSilent = (state: GameState, speaker: Speaker): boolean => state.relations.broken.some((who) => peopleOf(state)[who].speaker === speaker);

/** One of the ways to say something. `line` only ever counts up. */
export function linesFor(state: GameState, who: Rival, about: Situation, line: number, order: Order | undefined = newestOf(state, who)): readonly string[] {
  const ways = peopleOf(state)[who].says[about], said = ways[line % ways.length] ?? [];
  if (order === undefined) return said;
  const left = Math.ceil((order.due - state.tick) / DAY);
  return said.map((words) => words.replace('{n}', String(order.crates)).replace('{ore}', ORE[order.ore].name.toLowerCase()).replace('{days}', String(left)).replace('{pay}', String(order.pay)));
}

/** Trust, and the raid that a refusal brings, are the simulation's own business, so that not answering comes to the same. */
function demandReply({ effects = [], ...reply }: Written, extra = ''): Written {
  return { ...reply, likely: `${reply.likely ?? ''}${extra}`, effects: effects.filter((effect) => !('trust' in effect) && !('raid' in effect)) };
}
/** In the same words as a refusal that brings one. */
const withRaid = (likely: string, ships: number): string => likely.replace('. ', `, and brings a raid of ${ships}. `);
/** What Vex says as soon as a demand is met, when meeting the next one too would bring ships. */
const TOO_WILLING: readonly (readonly string[])[] = [
  ['Paid, and promptly. So there is more.', 'If you pay the next one too, I shall come and look for it.'],
  ['You did not even argue. I have made a note of that.', 'Pay the next one as nicely, and I shall come and see what else you have.'],
];
function demandCall(state: GameState, { id, who }: Waiting, heard: readonly string[]): Call | null {
  const { made, due } = state.relations.demands, asked = peopleOf(state)[who].demands[made - 1], then = ifMet(state);
  if (asked === undefined || due === null) return null;
  const { replies, ...call } = toCall(state, {
    id: `people-${id}`, who: peopleOf(state)[who].speaker, lines: asked.lines,
    replies: [demandReply(then === 'raid' ? { ...asked.meet, likely: withRaid(asked.meet.likely ?? '', shipsIfMet(state)) } : asked.meet), demandReply(asked.refuse, atPeace(state, who) ? ' It ends our truce.' : '')],
  });
  const odo = hides(state) && heard.includes(FETCHED) ? taleWords().ODO_ON_DEMANDS[asked.id] : undefined, after: Call = { id: `people-${id}-met`, who: call.who, lines: TOO_WILLING[Math.floor(made / 2) % TOO_WILLING.length] ?? [], ...(state.tale === null ? { waits: true } : { page: true }), replies: [{ text: 'I see', then: [] }] };
  return {
    ...call, ...(odo === undefined ? {} : { odo }), waits: true, until: `Answer within ${days(due - state.tick)}. No answer is a no.`,
    // Yes comes first, in the order they are written.
    replies: replies.map((reply, n) => ({ ...reply, then: [...reply.then, { type: 'answer', met: n === 0 }], ...(n === 0 && then === 'warning' ? { after } : {}) })),
  };
}

/** What a call that is not a demand can be answered with. */
function repliesTo(state: GameState, waiting: Waiting): readonly Reply[] {
  const { id, who, about } = waiting, heard = { type: 'heard', call: id } as const, name = shortOf(who, state);
  if (about === 'truceOffer') return [
    { text: 'Sign the truce', likely: `Holds for ${TRUCE.days} days. If we attack first, ${name}’s trust drops to 0 and the others take away 1.`, then: [heard, { type: 'truce', who }] },
    { text: 'Not now', likely: 'Costs nothing. You can still sign it under Comms.', then: [heard] },
  ];
  const order = orderIn(state, waiting);
  if (about === 'orderOffer' && order !== undefined) return [{
    text: 'Show me the crates',
    likely: order.small === true ? `The hauler would pay about ${haulerPays(state, order)}. Too small to change what they think of us.` : `The hauler would pay about ${haulerPays(state, order)}. ${state.relations.trust[who] < MOST_TRUST ? 'Fill it for 1 trust. ' : ''}Miss it, and it costs 1.`, then: [heard],
  }];
  return [{ text: about === 'breakingWarning' ? 'That was odd' : about === 'attack' ? 'We will be ready' : 'Send them home, please', then: [heard] }];
}

/** The call that a rival is waiting to make, or null. */
export function waitingCall(state: GameState, who: Rival, heard: readonly string[] = []): Call | null {
  const waiting = firstCall(state, who);
  if (waiting === undefined) return null;
  if (waiting.about === 'demand') return demandCall(state, waiting, heard);
  return { id: `people-${waiting.id}`, who: peopleOf(state)[who].speaker, lines: linesFor(state, who, waiting.about, waiting.line, orderIn(state, waiting)), waits: true, replies: repliesTo(state, waiting), ...(waiting.about === 'breakingWarning' ? { odd: true } : {}) };
}

/** Why nobody is on the line any more, or null while somebody is. What they said before that would sound as if nothing had happened. */
export function noAnswer(state: GameState, who: Rival): string | null {
  if (bondOf(state, who) !== 'gone') return null;
  return who !== 'kryll' ? 'Left when we pushed. Nobody answers.' : state.storm.phase === 'guard' ? 'The court has blown its whistle. Nobody answers.' : 'The court is empty. Nobody answers.';
}
/** What they last said, for under their name in Comms. Before that, a greeting that changes with the days. */
export function quote(state: GameState, who: Rival): string {
  const said = state.relations.said[who];
  if (state.relations.breaking[who] !== null) return linesFor(state, who, 'breakingWarning', dayOf(state))[0] ?? '';
  return (said === null ? linesFor(state, who, 'greeting', Math.floor(dayOf(state) / 12)) : linesFor(state, who, said.about, said.line)).join(' ');
}
