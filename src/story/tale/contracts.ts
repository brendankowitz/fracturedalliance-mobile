/**
 * The nine contracts of the new story, in the shapes of the old one. Each has a file of its own beside this one. Nobody
 * ever hears a clue, a truth or an ending of the old story in it.
 */
import { CONTRACT_STORY, type ContractStory, type StoryContractId } from '../contracts';
import { contract1 } from './contract-1';
import { contract2 } from './contract-2';
import { CONTRACT_3A } from './contract-3a';
import { CONTRACT_3B } from './contract-3b';
import { CONTRACT_4 } from './contract-4';
import { ORDERS } from './contract-5';
import { CONTRACT_5A } from './contract-5a';
import { CONTRACT_5B } from './contract-5b';
import { contract6 } from './contract-6';
import { contract7 } from './contract-7';
import type { TaleContract } from './types';

/** Until the rules of the court are here, these end where the old ones do: nobody finds the orders, and nobody says that they were read. */
const beforeTheCourt = (story: TaleContract, { won }: ContractStory): TaleContract => ({ ...story, mid: story.mid.filter((call) => !ORDERS.includes(call)), won: [won] });

export const TALE_STORY: Readonly<Record<StoryContractId, ContractStory | TaleContract>> = {
  '1': contract1, '2': contract2, '3a': CONTRACT_3A, '3b': CONTRACT_3B, '4': CONTRACT_4, '5a': beforeTheCourt(CONTRACT_5A, CONTRACT_STORY['5a']), '5b': beforeTheCourt(CONTRACT_5B, CONTRACT_STORY['5b']), '6': contract6, '7': contract7,
};
