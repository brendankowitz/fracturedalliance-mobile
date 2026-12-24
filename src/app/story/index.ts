/** Who calls, and when, and what the plates say. Every word comes from src/story. */
import { CONTRACTS, type ContractId } from '@game/contracts';
import type { GameState } from '@game/state';
import { LASTING } from '@progress/profile';
import { CAPTAINS } from '../../story/captains';
import { CONTRACT_STORY } from '../../story/contracts';
import { EVIDENCE, PLATES, WHOLE_NIGHT, type Plate } from '../../story/plates';
import type { Speaker, TruthId } from '../../story/types';
import { toCall, type Call, type ContractCalls } from './call';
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
import { peopleCall } from './people';
import { quickCall } from './quick';

export { isUseless, type Call, type Reply } from './call';

export const SPEAKERS: Readonly<Record<Speaker, { readonly name: string; readonly from: string; readonly art: string | null }>> = {
  marlow: { name: 'Marlow', from: 'Helion head office', art: null },
  vex: { name: 'Magistrate Vex', from: 'The Kryll', art: 'kryll' },
  odo: { name: 'Uncle Odo', from: 'The Hollum', art: 'motkaj' },
  elder: { name: 'The Elder', from: 'The Grund', art: 'brakkat' },
  crew: { name: 'Your crew', from: 'Anvil', art: null },
  helion: { name: 'Helion', from: 'Head office', art: null },
};

export const CONTRACT_CALLS: Readonly<Record<ContractId, ContractCalls>> = {
  '1': contract1, '2': contract2, '3a': contract3a, '3b': contract3b, '4': contract4, '5a': contract5a, '5b': contract5b, '6': contract6, '7': contract7,
};

/** What each of them says the first time they speak to this captain. */
function helloFrom(who: Speaker, { captain }: GameState, heard: readonly string[]): Call | null {
  if (captain === null || heard.includes(LASTING + who) || !(who === 'marlow' || who === 'vex' || who === 'odo' || who === 'elder')) return null;
  return { id: LASTING + who, who, lines: CAPTAINS[captain].hello[who], replies: [{ text: 'Hello', then: [] }] };
}

function contractCall(state: GameState, heard: readonly string[]): Call | null {
  const { opening, mid } = CONTRACT_STORY[state.contract], { when, deeds } = CONTRACT_CALLS[state.contract];
  const due = [...opening, ...mid].find(({ id }) => !heard.includes(id) && when[id]?.(state) === true);
  return due === undefined ? null : helloFrom(due.who, state, heard) ?? toCall(state, due, { deeds });
}
/** The contract's own calls come first. The others wait, and so must leave the state as they are answered. */
export const nextCall = (state: GameState, heard: readonly string[], truth: TruthId): Call | null =>
  (state.mode === 'quick' ? quickCall(state) : contractCall(state, heard) ?? peopleCall(state)) ?? findCall(state, truth);

export function plateOf(contract: ContractId, truth: TruthId): Plate {
  const { plate } = CONTRACTS[contract];
  return plate === 7 ? WHOLE_NIGHT[truth] : plate === 5 || plate === 6 ? EVIDENCE[truth][plate] : PLATES[plate];
}
