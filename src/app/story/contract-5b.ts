import { forSale } from '@game/plans';
import { atPeace } from '@game/relations';
import { dayOf } from '@game/state';
import type { ContractCalls } from './call';

export const contract5b: ContractCalls = {
  when: {
    '5b-hello': () => true,
    '5b-silo': () => true,
    '5b-truce': (s) => dayOf(s) >= 3 && atPeace(s, 'kryll'),
    // Their first missiles land on day 32, so its plans have to be on the hauler of day 20.
    '5b-catcher': (s) => dayOf(s) >= 9 && forSale(s, 'catcher'),
    // Sent, and no longer on the way or in the air.
    '5b-first': (s) => s.barrage.sent > 0 && !s.barrage.salvos.some(({ side }) => side !== 'us'),
    '5b-decoy': (s) => s.barrage.spoiled,
    '5b-elder': (s) => dayOf(s) >= 60,
    '5b-close': (s) => s.barrage.best === 4 || s.barrage.best === 5,
  },
};
