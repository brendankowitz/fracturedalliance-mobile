import { atPeace } from '@game/relations';
import { dayOf } from '@game/state';
import type { ContractCalls } from './call';

export const contract5b: ContractCalls = {
  when: {
    '5b-hello': () => true,
    '5b-silo': () => true,
    '5b-truce': (s) => dayOf(s) >= 3 && atPeace(s, 'kryll'),
    '5b-first': (s) => s.barrage.felt,
    '5b-decoy': (s) => s.barrage.spoiled,
    '5b-elder': (s) => dayOf(s) >= 60,
    '5b-close': (s) => s.barrage.best === 4 || s.barrage.best === 5,
  },
};
