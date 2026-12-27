/** Who calls, and when, and what the plates say. Every word comes from src/story. */
import { DAY } from '@game/content';
import { CONTRACTS, type ContractId } from '@game/contracts';
import { isBroken } from '@game/relations';
import { losers, refusedBy } from '@game/sides';
import { dayOf, type GameState } from '@game/state';
import { LASTING, REMEMBERED, SOS_HEARD } from '@progress/profile';
import { CAPTAINS } from '../../story/captains';
import { CONTRACT_STORY, type ContractStory } from '../../story/contracts';
import { ENDINGS } from '../../story/endings';
import { EVIDENCE, PLATES, WHOLE_NIGHT, type Plate } from '../../story/plates';
import { COPY_CALLS } from '../../story/copies';
import { TAB_CALL } from '../../story/tab';
import type { Speaker, Talk, TruthId } from '../../story/types';
import { CONDITIONS } from '../names';
import { toCall, type Call, type Charter, type ContractCalls } from './call';
import { clueCall } from './clues';
import { contract1 } from './contract-1';
import { contract2 } from './contract-2';
import { contract3a } from './contract-3a';
import { contract3b } from './contract-3b';
import { contract4 } from './contract-4';
import { contract5a } from './contract-5a';
import { contract5b } from './contract-5b';
import { contract6 } from './contract-6';
import { contract7, helpCall } from './contract-7';
import { crisisCall } from './crisis';
import { findCall } from './finds';
import { isSilent } from './people';
import { quickCall } from './quick';
import { taleWords } from './told';
import type { Chapter } from './who';

export { NO_CHARTER, useless, type Call, type Charter, type GlassLook, type Reply } from './call';

export const CONTRACT_CALLS: Readonly<Record<ContractId, ContractCalls>> = {
  '1': contract1, '2': contract2, '3a': contract3a, '3b': contract3b, '4': contract4, '5a': contract5a, '5b': contract5b, '6': contract6, '7': contract7,
};
export const callsOf = ({ tale, contract }: Chapter): ContractCalls => (tale === null ? CONTRACT_CALLS : taleWords().TALE_CALLS)[contract];
export const storyOf = ({ tale, contract }: Chapter): ContractStory => (tale === null ? CONTRACT_STORY : taleWords().TALE_STORY)[contract];

/** What each of them says the first time they speak to this captain. */
function helloFrom(who: Speaker, { captain }: GameState, heard: readonly string[]): Call | null {
  if (captain === null || heard.includes(LASTING + who) || !(who === 'marlow' || who === 'vex' || who === 'odo' || who === 'elder')) return null;
  return { id: LASTING + who, who, lines: CAPTAINS[captain].hello[who], replies: [{ text: 'Hello', then: [] }] };
}
/** A call that waited under Comms, after their hello when they have never spoken to this captain. */
export function greeted(state: GameState, heard: readonly string[], call: Call): Call {
  const hello = helloFrom(call.who, state, heard);
  return hello === null ? call : { ...hello, replies: hello.replies.map((reply) => ({ ...reply, after: call })) };
}

/** What is said at the start of a charter about how the last one ended: at once, and a few days later. */
function remembered(state: GameState, heard: readonly string[], { before, path }: Charter): Call | null {
  if (before === null || path.length > 0 && state.contract !== '4') return null;
  const n = ENDINGS[before].next.calls.findIndex((_, each) => !heard.includes(REMEMBERED + String(each)) && dayOf(state) >= 1 + each * 5), talk = ENDINGS[before].next.calls[n];
  return talk === undefined ? null : toCall(state, { id: REMEMBERED + String(n), ...talk, replies: [{ text: 'It is good to be back' }] });
}
/** Once in a charter somebody says something about plans that were copied: whoever sold them, and later Marlow. */
function copyCall(state: GameState, heard: readonly string[]): Call | null {
  const { tale, plans: { copied } } = state;
  if (copied === null) return null;
  const { sold, noticed } = tale === null ? COPY_CALLS : taleWords().TALE_COPY_CALLS, due = [sold, ...(state.tick >= copied + 10 * DAY ? [noticed] : [])].map((call) => ({ ...call, id: LASTING + call.id })).find(({ id, who }) => !heard.includes(id) && !isSilent(state, who));
  return due === undefined ? null : toCall(state, due);
}
/** Odo's call for help. He sounds like nobody who says hello first, and it waits until a raid is over, because we fly out at once. */
function sosCall(state: GameState, heard: readonly string[]): Call | null {
  const { tale, contract } = state;
  if (tale === null || !(contract === '3a' || contract === '3b') || heard.includes(SOS_HEARD) || dayOf(state) < 6 || state.rocks[0].ships.length > 0) return null;
  const { SOS } = taleWords();
  return { ...toCall(state, SOS), id: SOS_HEARD, plain: SOS.plain };
}
/** What the story rings by itself. The contract's own calls come first, then what gives the truth away. */
function storyCall(state: GameState, heard: readonly string[], charter: Charter): Call | null {
  const sos = sosCall(state, heard);
  if (sos !== null) return sos;
  const { opening, mid } = storyOf(state), { when, deeds, sure, likely } = callsOf(state);
  const due = [...opening, ...mid].find(({ id, who }) => !heard.includes(id) && !isSilent(state, who) && when[id]?.(state, charter) === true);
  const call = remembered(state, heard, charter) ?? (due === undefined ? helpCall(state, heard) ?? copyCall(state, heard) ?? clueCall(state, heard, charter) : toCall(state, due, { deeds, sure, likely }));
  if (call === null) return null;
  const sky = call.id === opening[0]?.id && state.condition !== null ? CONDITIONS[state.condition] : null;
  return helloFrom(call.who, state, heard) ?? (sky === null ? call : { ...call, plain: `${sky.name}: ${sky.line}` });
}
/**
 * What rings by itself. Finds come last, and so must leave the state as they are answered. In a contract, calls from
 * rivals do not ring: they wait under Comms.
 */
export const nextCall = (state: GameState, heard: readonly string[], charter: Charter): Call | null =>
  (state.mode === 'quick' ? crisisCall(state) ?? quickCall(state) : storyCall(state, heard, charter)) ?? findCall(state, charter.truth ?? 'clerk') ?? tabCall(state, heard);

/** Marlow, the first time the crew goes unpaid in a charter, and in each belt. */
function tabCall(state: GameState, heard: readonly string[]): Call | null {
  const quick = state.mode === 'quick';
  // Marlow has no more to say of money in a belt after the new story.
  if (!state.crewUnpaid || state.quick.scenario !== null || (quick ? state.quick.tabHeard : heard.includes(TAB_CALL.id))) return null;
  return toCall(state, TAB_CALL, quick ? { close: () => [{ type: 'tabHeard' }] } : {});
}

/** What somebody has to say about how a contract ended. After a war it is whoever lost it, or whoever won it over us: the one we refused, or whose ships are there when we took no side. */
export function lastWord(state: GameState, how: 'won' | 'late' | 'command'): Talk {
  const { won, forced, lost, war } = storyOf(state), against = refusedBy(state) ?? state.rocks[0].ships.map(({ side }) => side).find((side) => side === 'hollum' || side === 'grund') ?? null, beaten = losers(state).find((who) => isBroken(state, who));
  if (how === 'won' && forced !== undefined && state.joining.pieces.at(-1)?.how === 'pushed') return forced;
  if (how === 'won') return beaten === undefined ? won : war?.beaten[beaten] ?? won;
  return how === 'late' ? lost.deadline : against === null ? lost.command : war?.beatUs[against] ?? lost.command;
}

/** What a contract of the old story turns up. */
export function plateOf(contract: ContractId, truth: TruthId): Plate {
  const { plate } = CONTRACTS[contract];
  return plate === 7 ? WHOLE_NIGHT[truth] : plate === 5 || plate === 6 ? EVIDENCE[truth][plate] : PLATES[plate];
}
