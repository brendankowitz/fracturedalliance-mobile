import { RECALL } from '@game/crisis';
import { isEnemy, finished, type Building, type GameState } from '@game/state';
import { shootsShips } from '@game/turrets';
import type { Tells } from './tells';
import { days } from './words';

/** What the header counts down to, in the place of the raids that have stopped. */
export function crisisWatch({ crisis: { now, over, due, waves, closer }, tick }: GameState): { readonly text: string; readonly near: boolean } | null {
  if (now === null || over !== null) return null;
  if (closer !== null) return { text: 'Closing ship', near: true };
  return waves > 0 ? { text: `Wave ${waves} of ${RECALL.escorts.length}`, near: true } : { text: `Recall in ${days(due - tick)}`, near: false };
}

const several = (n: number, one: string): string => (n === 0 ? `no ${one}` : `${n} ${one}${n === 1 ? '' : 's'}`);

/** A ship that comes in from above is on the screen of the smallest phone once it is this near. */
const IN_SIGHT = -300;

export const crisisTells: Tells = {
  notes: {
    waveCame: ({ wave }) => `Wave ${wave} of ${RECALL.escorts.length}.`,
    crisisHeld: () => 'The closing ship is down. The belt stays open!',
    crisisLost: () => 'They have closed the belt, and gone home.',
  },
  cues: { crisisWarned: { name: 'call' }, crisisHeld: { name: 'won' }, crisisLost: { name: 'powerCut' } },
  urgent({ crisis: { now, over } }, colony) {
    if (now === null || over !== null || colony.alert || !colony.buildings.some((b) => b.on && shootsShips(b)) || !colony.ships.some((ship) => isEnemy(colony, ship) && ship.y > IN_SIGHT)) return null;
    return 'Tap Alert! Every turret fires twice as fast.';
  },
  calm(state, colony) {
    const { now, over, waves, due } = state.crisis, standing = (what: (b: Building) => boolean): number => colony.buildings.filter((b) => what(b) && finished(b)).length;
    return now === null || over !== null || waves > 0 ? null : `The recall comes in ${days(due - state.tick)}. You have ${several(standing(shootsShips), 'turret')} and ${several(standing(({ kind }) => kind === 'shield'), 'shield')}.`;
  },
};
