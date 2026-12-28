/** When the calls of contract 3a come in the new story. */
import type { ContractCalls } from '../call';
import { contract3a as old } from '../contract-3a';
import { GUEST_WHEN } from './contract-3';

const { '3a-wave': met, '3a-hello': hello, '3a-scout': scout, '3a-found': found, '3a-settled': settled, '3a-offer': offer, '3a-late': late } = old.when;
export const contract3a: ContractCalls = {
  when: { ...GUEST_WHEN, '3a-hello': hello, '3a-scout': scout, '3a-map': met, '3a-found': found, '3a-settled': settled, '3a-offer': offer, '3a-late': late },
};
