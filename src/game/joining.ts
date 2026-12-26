/** Two rocks that have become one place. */
import { one, shape, type Check } from './check';
import type { Party } from './sides';

/** What a joined rock is, from one contract to the next. */
export interface Joined {
  readonly who: Party;
  readonly how: 'asked' | 'pushed';
}
export const isJoined: Check = shape<Joined>({ who: one('hollum', 'grund'), how: one('asked', 'pushed') });
