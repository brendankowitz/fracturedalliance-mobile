/** When the calls of contract 3b come in the new story. */
import type { ContractCalls } from '../call';
import { contract3b as old } from '../contract-3b';
import { GUEST_WHEN } from './contract-3';

const { '3b-odo': short, '3b-hello': hello, '3b-how': how, '3b-one': one, '3b-elder': elder, '3b-last': last } = old.when;
export const contract3b: ContractCalls = {
  when: { ...GUEST_WHEN, '3b-hello': hello, '3b-how': how, '3b-wren': short, '3b-one': one, '3b-elder': elder, '3b-last': last },
};
