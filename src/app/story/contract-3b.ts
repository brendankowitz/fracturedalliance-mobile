import { DAY } from '@game/content';
import { orderOf } from '@game/orders';
import type { ContractCalls } from './call';

export const contract3b: ContractCalls = {
  when: {
    '3b-hello': () => true,
    '3b-how': (s) => s.orders.made > 0,
    '3b-clash': (s) => orderOf(s, 'kryll')?.ore === 'greyline' && orderOf(s, 'hollum')?.ore === 'greyline',
    '3b-odo': (s) => { const order = orderOf(s, 'hollum'); return order !== undefined && order.due - s.tick <= 10 * DAY; },
    '3b-one': (s) => s.orders.filled > 0,
    '3b-elder': (s) => orderOf(s, 'grund')?.passed === true,
    '3b-last': (s) => s.orders.filled > 1,
  },
};
