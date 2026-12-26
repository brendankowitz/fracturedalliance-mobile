/** The call in contract 3 that only we hear. The flight to fetch Odo follows at once. */
import type { Call } from '../types';

export const SOS: Call & { readonly plain: string } = {
  id: 'sos', who: 'odo', when: 'Contract 3, day 6 or later, as soon as no ship is over Anvil',
  lines: ['My friend. I am told I am dead.', 'I would like to be fetched before it is true.'],
  plain: 'SOS, on the old rescue channel. Nobody else listens to it.',
  replies: [{ text: 'We are coming, Odo' }],
};
