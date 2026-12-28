import { isReady } from '@game/fleet';
import { atPeace } from '@game/relations';
import { dayOf } from '@game/state';
import type { ContractCalls } from './call';

export const contract5a = {
  when: {
    '5a-hello': () => true,
    '5a-dock': () => true,
    '5a-truce': (s) => dayOf(s) >= 3 && atPeace(s, 'kryll'),
    '5a-hit': (s) => s.fleet.away !== null && s.rocks[0].ships.some(({ hull }) => hull === 'contempt'),
    '5a-odo': (s) => dayOf(s) >= 45,
    '5a-racks': (s) => s.fleet.ships.filter((craft) => isReady(s, craft)).length >= 4,
    '5a-half': (s) => (s.fleet.contempt?.dented ?? 0) > 0,
  },
} satisfies ContractCalls;
