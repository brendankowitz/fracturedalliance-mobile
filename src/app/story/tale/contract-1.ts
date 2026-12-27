/** When the calls of contract 1 come in the new story. Those that teach the game come first, and as they always did. */
import { dayOf } from '@game/state';
import { contract1 as old } from '../contract-1';
import type { ContractCalls } from '../call';

export const contract1: ContractCalls = {
  ...old,
  when: { ...old.when, '1-odo': (s) => dayOf(s) >= 3, '1-wren': (s) => dayOf(s) >= 4, '1-light': (s) => dayOf(s) >= 32, '1-supper': (s) => dayOf(s) >= 36 },
};
