import { dayOf } from '@game/state';
import { hauler } from '@game/trade';
import type { ContractCalls } from './call';

export const contract1: ContractCalls = {
  when: {
    hello: () => true,
    hauler: (s) => hauler(s).docked,
    grow: (s) => dayOf(s) >= 24 && s.rocks[0].people <= 4,
    picture: (s) => dayOf(s) >= 72,
  },
};
