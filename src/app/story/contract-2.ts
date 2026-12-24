import { forSale } from '@game/plans';
import { contractOf, dayOf, type GameState } from '@game/state';
import { plansCost } from '@game/turrets';
import type { ContractCalls } from './call';

const raidOver = (n: number) => (s: GameState): boolean =>
  s.raid.sent >= n && s.rocks[0].ships.length === 0 && dayOf(s) > (contractOf(s).raids[n - 1]?.day ?? 0);

export const contract2: ContractCalls = {
  when: { notice: () => true, guard: (s) => dayOf(s) >= 2, plans: (s) => forSale(s, 'turret') && s.credits >= plansCost('turret') && s.rocks[0].buildings.some(({ kind }) => kind === 'popgun'), first: raidOver(1), second: raidOver(2) },
};
