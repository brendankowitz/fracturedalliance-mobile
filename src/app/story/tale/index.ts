/** When the calls of the new story come, by contract. Each belongs to the words of the same contract in src/story/tale/contracts.ts. */
import type { ContractId } from '@game/contracts';
import type { ContractCalls } from '../call';
import { contract1 } from '../contract-1';
import { contract2 } from '../contract-2';
import { contract3a } from '../contract-3a';
import { contract3b } from '../contract-3b';
import { contract4 } from '../contract-4';
import { contract5a } from '../contract-5a';
import { contract5b } from '../contract-5b';
import { contract6 } from '../contract-6';
import { contract7 } from '../contract-7';

/** One that is still taken from the old story goes with the old words. */
export const TALE_CALLS: Readonly<Record<ContractId, ContractCalls>> = {
  '1': contract1, '2': contract2, '3a': contract3a, '3b': contract3b, '4': contract4, '5a': contract5a, '5b': contract5b, '6': contract6, '7': contract7,
};
