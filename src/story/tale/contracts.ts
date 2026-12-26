/**
 * The nine contracts of the new story, in the shapes of the old one. Each has a file of its own beside this one. Nobody
 * ever hears a clue, a truth or an ending of the old story in it.
 */
import type { CONTRACT_STORY } from '../contracts';
import { contract1 } from './contract-1';
import { contract2 } from './contract-2';
import { contract3a } from './contract-3a';
import { contract3b } from './contract-3b';
import { contract4 } from './contract-4';
import { contract5a } from './contract-5a';
import { contract5b } from './contract-5b';
import { contract6 } from './contract-6';
import { contract7 } from './contract-7';

export const TALE_STORY: typeof CONTRACT_STORY = {
  '1': contract1, '2': contract2, '3a': contract3a, '3b': contract3b, '4': contract4, '5a': contract5a, '5b': contract5b, '6': contract6, '7': contract7,
};
