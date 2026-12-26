/** Two rocks that have become one place. */
import type { Party } from './sides';

/** What a joined rock is, from one contract to the next. */
export interface Joined {
  readonly who: Party;
  readonly how: 'asked' | 'pushed';
}
