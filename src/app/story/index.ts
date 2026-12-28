/** Who calls, and when, and what the plates say. Every word comes from src/story. */
import { DAY } from '@game/content';
import { CONTRACTS, type ContractId } from '@game/contracts';
import { isBroken } from '@game/relations';
import { losers, refusedBy } from '@game/sides';
import { dayOf, underAttack, type GameState } from '@game/state';
import { FETCHED, LASTING, lastingNames, REMEMBERED, SOS_HEARD } from '@progress/profile';
import { CAPTAINS } from '../../story/captains';
import { CONTRACT_STORY, type ContractStory } from '../../story/contracts';
import { ENDINGS } from '../../story/endings';
import { EVIDENCE, PLATES, WHOLE_NIGHT, type Plate } from '../../story/plates';
import { COPY_CALLS } from '../../story/copies';
import { TAB_CALL } from '../../story/tab';
import { isFor, type OneOf, type Said, type SoFar, type TaleCall, type TaleContract, type TaleSpeaker, type TaleTalk } from '../../story/tale/types';
import type { TruthId } from '../../story/types';
import { CONDITIONS } from '../names';
import { toCall, type Call, type Charter, type ContractCalls, type GlassLook } from './call';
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
import { isOnOurOwn, isWrens, type Chapter } from './who';

export { NO_CHARTER, useless, type Call, type Charter, type GlassLook, type Reply } from './call';

export const CONTRACT_CALLS: Readonly<Record<ContractId, ContractCalls>> = {
  '1': contract1, '2': contract2, '3a': contract3a, '3b': contract3b, '4': contract4, '5a': contract5a, '5b': contract5b, '6': contract6, '7': contract7,
};
export const callsOf = ({ tale, contract }: Chapter): ContractCalls => (tale === null ? CONTRACT_CALLS : taleWords().TALE_CALLS)[contract];
export const storyOf = ({ tale, contract }: Chapter): ContractStory | TaleContract => (tale === null ? CONTRACT_STORY : taleWords().TALE_STORY)[contract];

/** What each of them says the first time they speak to this captain. */
function helloFrom(who: TaleSpeaker, state: GameState, heard: readonly string[]): Call | null {
  const { captain } = state;
  // Nobody has met Odo for the first time since his ship was lost.
  if (captain === null || heard.includes(LASTING + who) || (who === 'odo' && isWrens(state)) || !(who === 'marlow' || who === 'vex' || who === 'odo' || who === 'elder')) return null;
  const lines = CAPTAINS[captain].hello[who];
  // Marlow is the first to speak to anybody, and is heard.
  return { id: LASTING + who, who, lines, ...(who === 'marlow' ? { voiced: lines.map((_, n) => `hello-${captain}-${String(n + 1)}`) } : {}), replies: [{ text: 'Hello', then: [] }] };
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
/** What this charter has come to, for words that are only said in some. */
const soFar = ({ tale, contract }: Chapter, path: readonly ContractId[], heard: readonly string[] = []): SoFar => ({ path: [...path, contract], guest: heard.includes(FETCHED), vex: tale?.vex ?? null, elder: tale?.elder ?? null, kept: tale?.kept.length ?? 0, heard: lastingNames(heard) });
/** The name a call is kept under once it was heard. */
const nameOf = ({ id, once }: TaleCall): string => (once === true ? LASTING + id : id);

const isHiding = ({ look }: { readonly look?: GlassLook }): boolean => look === 'hiding';
/** Without Odo, as long as nobody has fetched him. */
function withoutOdo(call: Call): Call {
  const skip = (after: Call | undefined): Call | undefined => (after === undefined ? undefined : isHiding(after) ? skip(after.replies[0]?.after) : withoutOdo(after));
  const { odo, ...rest } = call;
  return { ...(odo === undefined ? call : rest), replies: call.replies.map(({ after, ...reply }) => { const next = skip(after); return next === undefined ? reply : { ...reply, after: next }; }) };
}
/** About the orders with the seal of the court, in the new story. */
function courtCall(state: GameState, heard: readonly string[]): Call | null {
  if (state.tale === null || state.storm.rock === null) return null;
  const call = taleWords().ordersCall(state, heard);
  return call !== null && isHiding(call) && !heard.includes(FETCHED) ? courtCall(state, [...heard, call.id]) : call;
}
/** In the new story nobody has time to talk in the middle of a raid, but for alarms, and about the court: that can be decided meanwhile, and what was not said before would be lost. */
const isRaided = ({ tale, rocks: [anvil] }: GameState): boolean => tale !== null && underAttack(anvil);
/** What the story rings by itself. The contract's own calls come first, then what gives the truth away. */
function storyCall(state: GameState, heard: readonly string[], charter: Charter): Call | null {
  const { opening, mid } = storyOf(state), all: readonly TaleCall[] = [...opening, ...mid], { when, deeds, sure, likely, alarms = [], insists = [] } = callsOf(state), now = soFar(state, charter.path, heard), raided = isRaided(state);
  const due = all.find((call) => !heard.includes(nameOf(call)) && isFor(call.only, now) && !isSilent(state, call.who) && (now.guest || !isHiding(call)) && (!raided || alarms.includes(call.id)) && when[call.id]?.(state, charter) === true);
  const rings = due === undefined && raided ? courtCall(state, heard) : remembered(state, heard, charter) ?? (due === undefined ? courtCall(state, heard) ?? helpCall(state, heard) ?? copyCall(state, heard) ?? clueCall(state, heard, charter)
    : { ...toCall(state, due, { deeds, sure, likely, now }), id: nameOf(due), ...(insists.includes(due.id) ? { insists: true as const } : {}) });
  if (rings === null) return null;
  const call = state.tale === null || now.guest ? rings : withoutOdo(rings);
  // The sky of a contract goes with the first word about the job, not with the news.
  const sky = call.id === all.find(({ look, once }) => look !== 'news' && once !== true)?.id && state.condition !== null ? CONDITIONS[state.condition] : null;
  return helloFrom(call.who, state, heard) ?? (sky === null ? call : { ...call, plain: `${sky.name}: ${sky.line}` });
}
/** We have promised to fetch Odo, and are on our way out. */
const isLeaving = ({ tale }: GameState, heard: readonly string[]): boolean => tale !== null && heard.includes(SOS_HEARD) && !heard.includes(FETCHED);
/**
 * What rings by itself. Finds come last, and so must leave the state as they are answered. In a contract, calls from
 * rivals do not ring: they wait under Comms. Whoever was `ignored` a moment ago lets the others through.
 */
export const nextCall = (state: GameState, heard: readonly string[], charter: Charter, ignored: readonly string[] = []): Call | null => (isLeaving(state, heard) ? null : ringing(state, [...heard, ...ignored], charter));
const ringing = (state: GameState, heard: readonly string[], charter: Charter): Call | null =>
  (state.mode === 'quick' ? crisisCall(state) ?? quickCall(state, charter) : storyCall(state, heard, charter)) ?? (isRaided(state) ? null : findCall(state, charter.truth ?? 'clerk') ?? tabCall(state, heard));

/** Marlow, the first time the crew goes unpaid in a charter, and in each belt. */
function tabCall(state: GameState, heard: readonly string[]): Call | null {
  const quick = state.mode === 'quick';
  // Marlow has no more to say of money in a belt after the new story.
  if (!state.crewUnpaid || state.quick.scenario !== null || (quick ? state.quick.tabHeard : heard.includes(TAB_CALL.id))) return null;
  return toCall(state, isOnOurOwn(state) ? { ...TAB_CALL, ...taleWords().EMPTY_PURSE } : TAB_CALL, quick ? { close: () => [{ type: 'tabHeard' }] } : {});
}

/** What somebody has to say about how a contract ended. After a war it is whoever lost it, or whoever won it over us: the one we refused, or whose ships are there when we took no side. */
export function lastWord(state: GameState, how: 'won' | 'late' | 'command', heard: readonly string[] = []): Said {
  const story = storyOf(state), { won, lost, forced } = story, war = 'war' in story ? story.war : undefined, against = refusedBy(state) ?? state.rocks[0].ships.map(({ side }) => side).find((side) => side === 'hollum' || side === 'grund') ?? null, beaten = losers(state).find((who) => isBroken(state, who));
  const { harbour: { end } } = state, byForce = end === null ? state.joining.pieces.at(-1)?.how === 'pushed' : end === 'force';
  if (how === 'won' && forced !== undefined && byForce) return forced;
  if (how === 'won') return (beaten === undefined ? undefined : war?.beaten[beaten]) ?? oneOf(state, won, heard);
  return oneOf(state, how === 'late' ? lost.deadline : (against === null ? undefined : war?.beatUs[against]) ?? lost.command, heard);
}
/** The one that is for this charter. The last is for whoever none was written for. */
function oneOf(state: GameState, words: TaleTalk | OneOf, heard: readonly string[]): TaleTalk {
  if ('who' in words) return words;
  const now = soFar(state, [], heard), found = words.find(({ only }) => isFor(only, now)) ?? words.at(-1);
  if (found === undefined) throw new Error(`Nobody has a last word on contract ${state.contract}`);
  return found;
}

/** What a contract of the old story turns up. */
export function plateOf(contract: ContractId, truth: TruthId): Plate {
  const { plate } = CONTRACTS[contract];
  return plate === 7 ? WHOLE_NIGHT[truth] : plate === 5 || plate === 6 ? EVIDENCE[truth][plate] : PLATES[plate];
}
