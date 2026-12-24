/** Who calls, and when, and what the plates say. Every word comes from src/story. */
import { CONTRACTS, type ContractId } from '@game/contracts';
import { isBroken } from '@game/relations';
import { losers, refusedBy } from '@game/sides';
import type { GameState } from '@game/state';
import { LASTING } from '@progress/profile';
import { CAPTAINS } from '../../story/captains';
import { CONTRACT_STORY } from '../../story/contracts';
import { EVIDENCE, PLATES, WHOLE_NIGHT, type Plate } from '../../story/plates';
import type { Speaker, Talk, TruthId } from '../../story/types';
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
import { contract7 } from './contract-7';
import { findCall } from './finds';
import { isSilent } from './people';
import { quickCall } from './quick';

export { NO_CHARTER, useless, type Call, type Charter, type Reply } from './call';

export const SPEAKERS: Readonly<Record<Speaker, { readonly name: string; readonly from: string }>> = {
  marlow: { name: 'Marlow', from: 'Helion head office' },
  vex: { name: 'Magistrate Vex', from: 'The Kryll' },
  odo: { name: 'Uncle Odo', from: 'The Hollum' },
  elder: { name: 'The Elder', from: 'The Grund' },
  crew: { name: 'Your crew', from: 'Anvil' },
  helion: { name: 'Helion', from: 'Head office' },
};

export const CONTRACT_CALLS: Readonly<Record<ContractId, ContractCalls>> = {
  '1': contract1, '2': contract2, '3a': contract3a, '3b': contract3b, '4': contract4, '5a': contract5a, '5b': contract5b, '6': contract6, '7': contract7,
};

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

/** What the story rings by itself. The contract's own calls come first, then what gives the truth away. */
function storyCall(state: GameState, heard: readonly string[], charter: Charter): Call | null {
  const { opening, mid } = CONTRACT_STORY[state.contract], { when, deeds, sure, likely } = CONTRACT_CALLS[state.contract];
  const due = [...opening, ...mid].find(({ id, who }) => !heard.includes(id) && !isSilent(state, who) && when[id]?.(state, charter) === true), call = due === undefined ? clueCall(state, heard, charter) : toCall(state, due, { deeds, sure, likely });
  return call === null ? null : helloFrom(call.who, state, heard) ?? call;
}
/**
 * What rings by itself. Finds come last, and so must leave the state as they are answered. In a contract, calls from
 * rivals do not ring: they wait under Comms.
 */
export const nextCall = (state: GameState, heard: readonly string[], charter: Charter): Call | null =>
  (state.mode === 'quick' ? quickCall(state) : storyCall(state, heard, charter)) ?? findCall(state, charter.truth ?? 'clerk');

/** What somebody has to say about how a contract ended. After a war it is whoever lost it, or whoever won it over us: the one we refused, or whose ships are there when we took no side. */
export function lastWord(state: GameState, how: 'won' | 'late' | 'command'): Talk {
  const { won, lost, war } = CONTRACT_STORY[state.contract], against = refusedBy(state) ?? state.rocks[0].ships.map(({ side }) => side).find((side) => side === 'hollum' || side === 'grund') ?? null, beaten = losers(state).find((who) => isBroken(state, who));
  if (how === 'won') return beaten === undefined ? won : war?.beaten[beaten] ?? won;
  return how === 'late' ? lost.deadline : against === null ? lost.command : war?.beatUs[against] ?? lost.command;
}

export function plateOf(contract: ContractId, truth: TruthId): Plate {
  const { plate } = CONTRACTS[contract];
  return plate === 7 ? WHOLE_NIGHT[truth] : plate === 5 || plate === 6 ? EVIDENCE[truth][plate] : PLATES[plate];
}
