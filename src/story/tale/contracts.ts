/**
 * The nine contracts of the new story, in the shapes of the old one. Each has a file of its own beside this one. Nobody
 * ever hears a clue, a truth or an ending of the old story in it.
 */
import type { ContractStory, StoryContractId } from '../contracts';
import { contract1 } from './contract-1';
import { contract2 } from './contract-2';
import { CONTRACT_3A } from './contract-3a';
import { CONTRACT_3B } from './contract-3b';
import { CONTRACT_4 } from './contract-4';
import { CONTRACT_5A } from './contract-5a';
import { CONTRACT_5B } from './contract-5b';
import { CONTRACT_6 } from './contract-6';
import { CONTRACT_7 } from './contract-7';
import type { TaleContract } from './types';

export const TALE_STORY: Readonly<Record<StoryContractId, ContractStory | TaleContract>> = {
  '1': contract1, '2': contract2, '3a': CONTRACT_3A, '3b': CONTRACT_3B, '4': CONTRACT_4, '5a': CONTRACT_5A, '5b': CONTRACT_5B, '6': CONTRACT_6, '7': CONTRACT_7,
};
