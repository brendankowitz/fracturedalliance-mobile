import { contractOf, dayOf, type GameState } from '@game/state';
import type { ContractCalls } from './call';

const raidOver = (n: number) => (s: GameState): boolean =>
  s.raid.sent >= n && s.rocks[0].ships.length === 0 && dayOf(s) > (contractOf(s).raids[n - 1]?.day ?? 0);

export const contract2: ContractCalls = {
  when: { notice: () => true, guard: (s) => dayOf(s) >= 2, first: raidOver(1), second: raidOver(2) },
};
