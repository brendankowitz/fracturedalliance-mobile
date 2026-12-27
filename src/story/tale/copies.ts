/** What is said about plans that the harbour sold, now that it is Wren's. */
import type { COPY_CALLS } from '../copies';
import type { Call } from '../types';

export const TALE_COPY_CALLS: Readonly<Record<keyof typeof COPY_CALLS, Call>> = {
  sold: {
    id: 'copy-wren', who: 'wren', when: 'As soon as plans are bought from the harbour',
    lines: ['Your plans, captain. I made the copy myself. Uncle Odo used to put his coffee on them. I do not.', 'If Helion asks, they fell out of a parcel. Parcels do that, when nobody looks after them.'],
    replies: [{ text: 'Nobody will ask' }],
  },
  noticed: {
    id: 'copy-marlow', who: 'marlow', when: 'Ten days after that',
    lines: ['Head office likes your new guns, captain. It has no memory of selling you the plans. It has looked twice.', 'I said you must be good at guessing. It is a very tidy guess. I have never seen one without a coffee ring.'],
    replies: [{ text: 'What a coincidence' }],
  },
};
