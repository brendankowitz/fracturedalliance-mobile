/** When the calls come that contracts 3a and 3b share. He is fetched early, and the days after that follow from it. */
import { dayOf, underAttack } from '@game/state';
import type { When } from '../call';

const from = (day: number): When => (s) => dayOf(s) >= day;

/** For whoever has never picked up: as soon as what the job is has been said. */
export const LATE_WHEN = { '3-sos': () => true, '3-aboard': () => true, '3-mirrel': () => true } satisfies Readonly<Record<string, When>>;

export const GUEST_WHEN = {
  '3-closed': () => true,
  // We fly out at once, and nobody leaves in the middle of a raid. What Marlow has to say about the job comes before it in the list.
  '3-sos': (s) => dayOf(s) >= 2 && !underAttack(s.rocks[0]),
  '3-aboard': from(1), '3-mirrel': from(1), '3-breathing': from(3), '3-funeral': from(5), '3-tins': from(9), '3-denied': from(24), '3-soup': from(40),
} satisfies Readonly<Record<string, When>>;
