/** Everything that is written for contracts 3 to 7 of the new story. */
import type { StoryContractId } from '../contracts';
import { CONTRACT_3A } from './contract-3a';
import { CONTRACT_3B } from './contract-3b';
import { CONTRACT_4 } from './contract-4';
import { CONTRACT_5A } from './contract-5a';
import { CONTRACT_5B } from './contract-5b';
import { CONTRACT_6 } from './contract-6';
import { CONTRACT_7 } from './contract-7';
import type { TaleContract } from './types';

export const LATER: Readonly<Record<Exclude<StoryContractId, '1' | '2'>, TaleContract>> = {
  '3a': CONTRACT_3A, '3b': CONTRACT_3B, '4': CONTRACT_4, '5a': CONTRACT_5A, '5b': CONTRACT_5B, '6': CONTRACT_6, '7': CONTRACT_7,
};
