import { forSale } from '@game/plans';
import { contractOf, dayOf, type GameState } from '@game/state';
import type { ContractCalls } from './call';

export const raidOver = (n: number) => (s: GameState): boolean =>
  s.raid.sent >= n && s.rocks[0].ships.length === 0 && dayOf(s) > (contractOf(s).raids[n - 1]?.day ?? 0);

export const contract2: ContractCalls = {
  when: {
    notice: () => true, guard: (s) => dayOf(s) >= 2,
    // The first hauler has gone, and whoever orders before the second has twins long before the second raid. So nobody may wait for the money to call.
    plans: (s) => dayOf(s) >= 14 && forSale(s, 'turret') && s.rocks[0].buildings.some(({ kind }) => kind === 'popgun'),
    first: raidOver(1), second: raidOver(2),
  },
};
