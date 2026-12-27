import { DAY } from '@game/content';
import { bondOf, openCalls, SLEEP_DAYS } from '@game/relations';
import { atStart } from '../story/people';
import { shortOf } from '../story/who';
import type { Tells } from './tells';
import { days } from './words';

export const relationsTells: Tells = {
  notes: {
    trust: (event, state) => (bondOf(state, event.who) !== null ? null : `${atStart(shortOf(event.who, state))} trusts us ${event.n > 0 ? 'more' : 'less'}.`),
    calling: (event, state) => `${atStart(shortOf(event.who, state))} is calling. Open Comms to answer.`,
    truceBroken: (event, state) => `We broke the truce with ${shortOf(event.who, state)}. Everybody has heard.`,
    truceEnded: (event, state) => `${atStart(shortOf(event.who, state))} has broken the truce. Ships are coming.`,
    truceOver: (event, state) => `The truce with ${shortOf(event.who, state)} has run out.`,
    truceSigned: (event, state) => `A truce with ${shortOf(event.who, state)}. Their ships stay at home.`,
    dealSigned: () => 'A standing deal. What we promised goes aboard first.',
    dealKept: (event, state) => `Deal with ${shortOf(event.who, state)} kept.`,
    dealMissed: (event, state) => `We missed our deal with ${shortOf(event.who, state)}. Miss the next and it ends.`,
    dealEnded: (event, state) => `${atStart(shortOf(event.who, state))} has ended our standing deal.`,
    help: (event, state) => `${atStart(shortOf(event.who, state))} has sent ships to help us.`,
    letGo: (event, state) => `We owe ${shortOf(event.who, state)} nothing now. Calls, orders and deals are closed, and cost no trust.`,
    agentDone: ({ who, task, caught }, state) => (bondOf(state, who) === 'gone' ? 'Our agent is back. There was nobody left to work on.' : caught ? `Our agent was caught. ${atStart(shortOf(who, state))} is calling.`
      : task === 'look' ? `Our agent has seen all of ${shortOf(who, state)}’s rock. It is in Comms.` : task === 'meddle' ? `${atStart(shortOf(who, state))}’s turrets sleep for ${SLEEP_DAYS} days.` : `Somebody else will be blamed for our next attack on ${shortOf(who, state)}.`),
  },
  cues: {
    calling: { name: 'call' }, truceSigned: { name: 'gate' }, dealSigned: { name: 'gate' }, dealKept: { name: 'sell', pitch: 5 }, dealMissed: { name: 'refuse' }, dealEnded: { name: 'refuse' },
    truceBroken: { name: 'refuse', pitch: -4 }, truceEnded: { name: 'siren', pitch: -4 }, help: { name: 'gate', pitch: 3 }, agentDone: { name: 'tap', pitch: 5 },
  },
  urgent(state) {
    const { demands } = state.relations, call = openCalls(state).find(({ about }) => about === 'demand');
    return call !== undefined && demands.due !== null && demands.due - state.tick <= 4 * DAY ? `${atStart(shortOf(call.who, state))} wants an answer within ${days(demands.due - state.tick)}. Open Comms.` : null;
  },
  calm(state) {
    const [call] = openCalls(state);
    return call === undefined ? null : `${atStart(shortOf(call.who, state))} is calling. Open Comms to answer.`;
  },
};
