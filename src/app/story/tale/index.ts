/**
 * Every word of the new story, and when its calls come. It is a part of the download by itself, which only whoever plays
 * that story needs: nothing but `loadTale` in ../told.ts may import it. Each contract has a file of its own.
 */
import type { ContractId } from '@game/contracts';
import type { ContractCalls } from '../call';
import { contract1 } from './contract-1';
import { contract2 } from './contract-2';
import { contract3a } from './contract-3a';
import { contract3b } from './contract-3b';
import { contract4 } from './contract-4';
import { contract5a } from './contract-5a';
import { contract5b } from './contract-5b';
import { contract6 } from './contract-6';
import { contract7 } from './contract-7';

export { COURT } from '../../../story/tale/court';
export { isFor } from '../../../story/tale/types';
export { ordersCall } from './orders';
export { TALE_STORY } from '../../../story/tale/contracts';
export { ODO_ON_DEMANDS } from '../../../story/tale/contract-4';
export { TALE_FORKS } from '../../../story/tale/forks';
export { TALE_FINDS } from '../../../story/tale/finds';
export { AFTER, ANOTHER_WAY, SOMETHING_ELSE } from '../../../story/tale/after';
export { TALE_BELTS } from '../../../story/tale/belts';
export { TALE_ENDINGS } from '../../../story/tale/endings';
export { ALWAYS_PLAYED, AT_THE_GATE, IF_KEPT, THE_CHOICE, WHAT_THEY_THINK } from '../../../story/tale/contract-7';
export { BOATS, JOINING, PUSHING } from '../../../story/tale/joining';
export { LINE } from '../../../story/tale/line';
export { TALE_COPY_CALLS } from '../../../story/tale/copies';
export * as PARTING from '../../../story/tale/parting';
export { FURNACE, RECORDINGS, written } from '../../../story/tale/recordings';
export { EMPTY_PURSE } from '../../../story/tale/harbour';
export { KNOWN_PEOPLE, TALE_PEOPLE } from '../../../story/tale/people';
export { STORM } from '../../../story/tale/storm';
export { RESCUE_LINES } from '../../../story/tale/rescue';
export { voicesIn, voicesOn, voiceUrl } from './voices';
export const TALE_CALLS: Readonly<Record<ContractId, ContractCalls>> = {
  '1': contract1, '2': contract2, '3a': contract3a, '3b': contract3b, '4': contract4, '5a': contract5a, '5b': contract5b, '6': contract6, '7': contract7,
};
