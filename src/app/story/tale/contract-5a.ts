/** When the calls of contract 5a come in the new story. */
import { dayOf } from '@game/state';
import type { ContractCalls } from '../call';
import { contract5a as old } from '../contract-5a';
import { DEEDS, INSISTS, SHARED_WHEN } from './contract-5';

const { '5a-hello': hello, '5a-dock': dock, '5a-truce': truce, '5a-hit': hit, '5a-odo': fighter, '5a-racks': racks, '5a-half': half } = old.when;
export const contract5a: ContractCalls = {
  deeds: DEEDS,
  alarms: ['5a-hit'],
  insists: INSISTS,
  when: { ...SHARED_WHEN, '5a-hello': hello, '5a-dock': dock, '5a-truce': truce, '5a-hit': hit, '5a-fighter': fighter, '5a-racks': racks, '5a-half': half, '5a-harbour': (s) => dayOf(s) >= 70 && s.fleet.contempt !== null },
};
