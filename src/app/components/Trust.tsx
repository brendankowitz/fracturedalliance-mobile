import type { ReactElement } from 'react';
import { bondOf, MOST_TRUST } from '@game/relations';
import type { GameState, Rival } from '@game/state';

const MOODS = ['Hostile', 'Wary', 'Civil', 'Friendly', 'Warm', 'A true friend'] as const;
/** For whoever is a friend for good, or gone for good, there is no more to count. */
export const BONDS = { friend: 'With us', gone: 'Gone' } as const;

/** Five marks. They count, so that the colour only repeats what they say. */
function Trust({ trust }: { readonly trust: number }): ReactElement {
  return (
    <span className={`trust ${trust < 2 ? 'low' : trust < 3 ? 'mid' : ''}`} role="img" aria-label={`Trust ${trust} of ${MOST_TRUST}`}>
      <small aria-hidden="true">Trust</small>{Array.from({ length: MOST_TRUST }, (_, n) => <i key={n} className={n < trust ? 'on' : ''} />)}
    </span>
  );
}
/** How things stand between somebody and us, wherever their face is. */
export function Mood({ state, who }: { readonly state: GameState; readonly who: Rival }): ReactElement {
  const bond = bondOf(state, who), trust = state.relations.trust[who];
  return bond !== null ? <b className={`bond ${bond}`}>{BONDS[bond]}</b> : <><Trust trust={trust} /><small>{MOODS[trust]}</small></>;
}
/** Whether they narrow their eyes at us. */
export const isSour = (state: GameState, who: Rival): boolean => bondOf(state, who) === null && state.relations.trust[who] === 0;
