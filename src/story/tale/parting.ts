/** The end of contract 2: Odo's ship leaves our dock. Whoever has missed the picture hears the news all the same. */
import type { Speaker } from '../types';

/** Each line under a lasting name, by which its recorded voice will be found. Never change one. */
type Words = Readonly<Record<string, string>>;
/** Somebody's words, and what there is to say to them. */
export interface Said { readonly who: Speaker; readonly words: Words; readonly reply: string }

export const GOODBYE: Said = {
  who: 'odo', reply: 'Safe trip, Odo',
  words: {
    'parting-fly': 'You did it, my friend! I had to see it. Now I must fly. The soup is on, and I am the one with the spoon.',
    'parting-supper': 'Come to the supper! Bring a chair. Bring two. I have told everybody that there are chairs.',
  },
};
/** Under the picture: while he goes, and when somebody finds words again. */
export const SEEN: Readonly<Record<'before' | 'after', Words>> = {
  before: { 'parting-waves': 'Uncle Odo’s ship leaves the dock. He is waving with both hands.' },
  after: { 'parting-captain': 'Captain? That was Odo’s ship.' },
};
export const NEWS: readonly Said[] = [
  {
    who: 'wren', reply: 'Vex did this?',
    words: {
      'parting-wreck': 'Captain, this is Wren. I am at what is left of Uncle Odo\'s ship. There were no survivors.',
      'parting-seal': 'I have the order to fire on him. It has the seal of the court on it. I am so very sorry.',
    },
  },
  {
    who: 'vex', reply: 'You have come after us for weeks',
    words: { 'parting-signed': 'This court signed no such thing.', 'parting-drawer': 'When I come, I send a notice. You have a drawer full of them.' },
  },
  {
    who: 'marlow', reply: 'So am I',
    words: {
      'parting-clock': 'I am sorry, captain. He sold me a clock once. It never worked. He came by every year, and we looked at it together.',
      'parting-carry-on': 'Head office says that you are to carry on. I am only passing it on.',
    },
  },
];
