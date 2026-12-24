/** What Marlow says of Helion's tab. */
import type { Call } from './types';

export const TAB_CALL: Call = {
  id: 'tab-full', who: 'marlow', when: 'The first time the tab at Helion is full',
  lines: ['Good news, captain! Your tab is full. Bad news: it was paying your crew.', 'They are cross, and pay half rent. Sell some ore. Half of it goes on the tab, and at 30 they are paid again.'],
  replies: [{ text: 'I will sell some ore' }],
};
