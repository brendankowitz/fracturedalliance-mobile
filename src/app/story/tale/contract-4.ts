/** When the calls of contract 4 come in the new story. */
import { dayOf } from '@game/state';
import type { ContractCalls, When } from '../call';
import { contract4 as old } from '../contract-4';
import { LATE_WHEN } from './contract-3';

const from = (day: number): When => (s) => dayOf(s) >= day;
const { '4-hello': hello, '4-truce': truce, '4-orders': orders, '4-freight': freight, '4-alarm': alarm, '4-why': why, '4-sign': sign, '4-deal': deal, '4-agent': agent } = old.when;
export const contract4: ContractCalls = {
  ...old,
  alarms: ['4-alarm'],
  when: {
    ...LATE_WHEN, '4-hello': hello, '4-refuse': () => true, '4-truce': truce, '4-orders': orders, '4-freight': freight, '4-alarm': alarm, '4-why': why, '4-sign': sign, '4-deal': deal, '4-agent': agent,
    'rec-3-kept': (s) => dayOf(s) >= 2 && s.tale?.kept.includes(3) === true, 'rec-3-burned': (s) => dayOf(s) >= 2 && s.tale?.burned.includes(3) === true,
    '4-folder': from(40), '4-elder': from(52), '4-copy': from(66), '4-mirrel': from(90), '4-boots': from(100),
  },
};
