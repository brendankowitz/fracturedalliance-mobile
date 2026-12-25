/** Who rings about what threatens the whole belt. Every word of theirs comes from src/story, and the plain line under it is ours. */
import { friendOf, type News } from '@game/crisis';
import type { GameState } from '@game/state';
import { CRISES, type CrisisId } from '../../story/crises';
import type { Speaker, Talk } from '../../story/types';
import { days } from '../tells/words';
import type { Call } from './call';

const FRIEND: Readonly<Record<ReturnType<typeof friendOf>, Speaker>> = { kryll: 'vex', hollum: 'odo', grund: 'elder' };
const REPLY: Readonly<Record<News, string>> = { warning: 'We will be ready', truce: 'Agreed', arrival: 'To the turrets', middle: 'Right', held: 'Back to work', lost: 'Back to work' };

/** One of them, and always the same in one belt. A warning is told in full. */
function told(state: GameState, crisis: CrisisId, news: News): readonly Talk[] {
  const { warning, truce, arrival, middle, end } = CRISES[crisis], one = (list: readonly Talk[]): readonly Talk[] => list.slice(state.seed % list.length).slice(0, 1);
  switch (news) {
    case 'warning': return warning;
    case 'truce': return truce.filter(({ who }) => who === FRIEND[friendOf(state)]);
    case 'arrival': return one(arrival);
    case 'middle': return one(middle);
    case 'held': case 'lost': return one(end[news]);
  }
}
function plainly(state: GameState, news: News): string {
  const { due, lamp } = state.crisis;
  switch (news) {
    case 'warning': return `A closing fleet comes in ${days(due - state.tick)}, in three waves. The last one brings the closing ship. Shoot that down, and the belt stays open.`;
    case 'truce': return 'Nobody raids us until it is over. They send a ship to help.';
    case 'middle': return 'The closing ship is here. Keep the red alert on: it takes all that the turrets have.';
    case 'held': return `${lamp ? 'One missed hauler is forgiven' : 'It counts as one more full hauler'}, and nobody raids us for the rest of this belt.`;
    case 'lost': return lamp ? 'It counts as one missed hauler. The raids begin again.' : 'You have one miss left, so this one does not count. The raids begin again.';
    case 'arrival': return 'Tap Alert while they are over us. The mines stop, and every turret fires twice as fast.';
  }
}

export function crisisCall(state: GameState): Call | null {
  const { now, news: [news] } = state.crisis;
  if (now === null || news === undefined) return null;
  const plain = plainly(state, news);
  // The last of them says what it means, and closes the matter.
  return told(state, now, news).reduceRight<Call | null>((after, { who, lines }) => ({
    id: `${now}-${news}`, who, lines, ...(after === null && { plain }),
    replies: [after === null ? { text: REPLY[news], then: [{ type: 'newsHeard' }] } : { text: 'Go on', then: [], after }],
  }), null);
}
