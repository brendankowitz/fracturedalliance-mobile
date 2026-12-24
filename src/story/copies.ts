/** What is said about plans that Odo sold. Each is said once in a charter. */
import type { Call } from './types';

export const COPY_CALLS = {
  sold: {
    id: 'copy-odo', who: 'odo', when: 'As soon as plans are bought from him',
    lines: ['My friend, your plans! I found them. They fell. From where? My friend, nobody asks.', 'There may be a coffee ring where the barrels go. If so, build around it.'],
    replies: [{ text: 'What coffee ring?' }],
  },
  noticed: {
    id: 'copy-marlow', who: 'marlow', when: 'Ten days after that',
    lines: ['Head office likes your new guns, captain. It has no memory of selling you the plans. It has looked twice.', 'I said you must be good at guessing. My own copy has a coffee ring where the barrels go. So does yours, I hear.'],
    replies: [{ text: 'What a coincidence' }],
  },
} as const satisfies Readonly<Record<string, Call>>;
