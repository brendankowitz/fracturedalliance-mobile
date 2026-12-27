/** When the calls of contract 2 come in the new story. Those that teach the game come first, and as they always did. */
import { contractOf, dayOf, type GameState } from '@game/state';
import { contract2 as old, raidOver } from '../contract-2';
import type { ContractCalls } from '../call';

const NOTICE = 3;
/** Before a raid, and never after it. */
const served = (n: number) => (s: GameState): boolean => s.raid.sent < n && dayOf(s) >= (contractOf(s).raids[n - 1]?.day ?? Infinity) - NOTICE;

export const contract2: ContractCalls = {
  ...old,
  // Whatever the court has to say about a hearing is said in time.
  alarms: ['2-served-1', '2-served-2', '2-served-3'],
  when: {
    ...old.when, '2-served-1': served(1), '2-served-2': served(2), '2-served-3': served(3), '2-supper': (s) => dayOf(s) >= 32,
    '2-gunship': (s) => dayOf(s) >= (contractOf(s).gunship ?? Infinity) + 3,
    '2-help': (s) => raidOver(3)(s) && dayOf(s) > (contractOf(s).guest ?? Infinity),
  },
};
