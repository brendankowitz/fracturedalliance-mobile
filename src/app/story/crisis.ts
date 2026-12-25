/** Who rings about what threatens the whole belt. Every word of theirs comes from src/story, and the plain line under it is ours. */
import { CARE } from '@game/care';
import { friendOf, type News } from '@game/crisis';
import { DAY } from '@game/content';
import { at, type GameState } from '@game/state';
import { FALL, openBells } from '@game/tide';
import { CRISES, type CrisisId } from '../../story/crises';
import type { Speaker, Talk } from '../../story/types';
import { days } from '../tells/words';
import type { Call } from './call';

const FRIEND: Readonly<Record<ReturnType<typeof friendOf>, Speaker>> = { kryll: 'vex', hollum: 'odo', grund: 'elder' };
/** What we say to most of them, whatever comes. */
const REPLY: Readonly<Record<News, string>> = { warning: 'We will be ready', truce: 'Agreed', arrival: 'Here we go', middle: 'Right', held: 'Back to work', lost: 'Back to work' };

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
/** What holding out is worth, whatever it was. The numbers are those of THANKS in quick.ts. */
const won = (lamp: boolean): string => `${lamp ? 'One missed hauler is forgiven' : 'It counts as one more full hauler'}, and nobody raids us for the rest of this belt. They owe us one: the next two haulers ask for a third less.`;
const LOST = (lamp: boolean): string => `${lamp ? 'It counts as one missed hauler' : 'You have one miss left, so this one does not count'}, and some buildings need repair. The raids begin again.`;
/** The great tide, in the words of whoever has to live through it. */
function tidings(state: GameState, news: News): string {
  const { due, lamp } = state.crisis, bells = openBells(state), free = bells.filter((cell) => at(state.rocks[0], cell) === undefined);
  switch (news) {
    case 'warning': return `The tide comes in ${days(due - state.tick)}, and pulls for ${days(FALL.days * DAY)}. Only engines hold us. They go on the three lit squares${free.length < bells.length ? `, and ${free.length === 0 ? 'you can clear what stands there' : 'you can clear what stands on one'}` : ''}. Each burns up to ${FALL.days * FALL.ember * 2} ember.`;
    case 'truce': return 'Nobody raids us until it is over, and Odo sells ember at cost.';
    case 'arrival': return 'The bar shows how far we have slipped. Engines burn ember to push us back.';
    case 'middle': return `High tide: for ${days(FALL.high.days * DAY)} it pulls twice as hard. ${state.crisis.hard ? 'Keep Burn on: the engines push' : 'Tap Burn, and the engines push'} twice as hard too, for twice the ember.`;
    case 'held': return won(lamp);
    case 'lost': return LOST(lamp);
  }
}
/** The caretakers. */
function tidying(state: GameState, news: News): string {
  const { due, lamp, hard } = state.crisis;
  switch (news) {
    case 'warning': return `The caretakers come in ${days(due - state.tick)}, and stay for ${days(CARE.days * DAY)}. They put a flag on a building, and glue it shut a day later. Whoever has no job can talk them out of it. We are lost once ${CARE.most} are glued.`;
    case 'truce': return `Nobody raids us until it is over, and they lend us ${CARE.lent} people to talk to the caretakers.`;
    case 'arrival': return 'The bar shows how many are glued. Tap a flag or a glued building, and our people go there first.';
    case 'middle': return `They are in a hurry: for ${days(CARE.high.days * DAY)} they put up ${CARE.high.flags} flags a day. ${hard ? 'Keep All out on for now' : 'When All out glows, tap it'}: the mines stop, and everybody talks to them.`;
    case 'held': return won(lamp);
    case 'lost': return LOST(lamp);
  }
}
function plainly(state: GameState, news: News): string {
  const { due, lamp, now } = state.crisis, { alert } = state.rocks[0];
  if (now === 'tide') return tidings(state, news);
  if (now === 'caretakers') return tidying(state, news);
  switch (news) {
    case 'warning': return `A closing fleet comes in ${days(due - state.tick)}, in three waves. The last one brings the closing ship. Shoot that down, and the belt stays open.`;
    case 'truce': return 'Nobody raids us until it is over. They send a ship to help.';
    case 'middle': return `The closing ship is here. ${alert ? 'Keep the red alert on' : 'Tap Alert'}: it takes all that the turrets have.`;
    case 'held': return won(lamp);
    case 'lost': return lamp ? 'It counts as one missed hauler. The raids begin again.' : 'You have one miss left, so this one does not count. The raids begin again.';
    case 'arrival': return `${alert ? 'Keep the red alert on' : 'Tap Alert'} while they are over us. The mines stop, and every turret fires twice as fast.`;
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
