import type { ReactElement } from 'react';
import { MOST_TRUST } from '@game/relations';

const MOODS = ['Hostile', 'Wary', 'Civil', 'Friendly', 'Warm', 'A true friend'] as const;
export const moodOf = (trust: number): string => MOODS[trust] ?? '';

/** Five marks. They count, so that the colour only repeats what they say. */
export function Trust({ trust }: { readonly trust: number }): ReactElement {
  return (
    <span className={`trust ${trust < 2 ? 'low' : trust < 3 ? 'mid' : ''}`} role="img" aria-label={`Trust ${trust} of ${MOST_TRUST}`}>
      <small aria-hidden="true">Trust</small>{Array.from({ length: MOST_TRUST }, (_, n) => <i key={n} className={n < trust ? 'on' : ''} />)}
    </span>
  );
}
