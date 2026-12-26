/** The end of contract 2: Odo's boat leaves our dock. Whoever has missed the picture hears the news all the same. */
import type { Talk } from '../types';

/** Somebody's words, and what there is to say to them. */
export interface Said extends Talk { readonly reply: string }

export const GOODBYE: Said = {
  who: 'odo', reply: 'Safe trip, Odo',
  lines: ['I must fly, my friend. The soup is on, and I am the one with the spoon.', 'Come to the supper! Bring a chair. Bring two. I have told everybody that there are chairs.'],
};
/** Under the picture, before and after. */
export const SEEN = ['Uncle Odo’s boat leaves the dock. He is waving with both hands.', 'Captain? That was Odo’s boat.'] as const;
export const NEWS: readonly Said[] = [
  {
    who: 'wren', reply: 'Vex did this?',
    lines: ['Captain, this is Wren. I am at what is left of Uncle Odo\'s boat. There were no survivors.', 'I have the order to fire on him. It has the seal of the court on it. I am so very sorry.'],
  },
  {
    who: 'vex', reply: 'You have come after us for weeks',
    lines: ['This court signed no such thing.', 'When I come, I send a notice. You have a drawer full of them.'],
  },
  {
    who: 'marlow', reply: 'So am I',
    lines: ['I am sorry, captain. He sold me a clock once. It never worked. He came by every year, and we looked at it together.', 'Head office says that you are to carry on. I am only passing it on.'],
  },
];
