import { DAY } from '@game/content';
import { SLEEP_DAYS } from '@game/relations';
import { SHORT, atStart } from '../story/people';
import type { Tells } from './tells';
import { days } from './words';

export const relationsTells: Tells = {
  notes: {
    trust: (event) => `${atStart(SHORT[event.who])} trusts us ${event.n > 0 ? 'more' : 'less'}.`,
    calling: (event) => `${atStart(SHORT[event.who])} is calling. Open Comms to answer.`,
    truceBroken: (event) => `We broke the truce with ${SHORT[event.who]}. Everybody has heard.`,
    truceEnded: (event) => `${atStart(SHORT[event.who])} has broken the truce. Ships are coming.`,
    truceOver: (event) => `The truce with ${SHORT[event.who]} has run out.`,
    truceSigned: (event) => `A truce with ${SHORT[event.who]}. Their ships stay at home.`,
    dealSigned: () => 'A standing deal. What we promised goes aboard first.',
    dealKept: (event) => `Deal with ${SHORT[event.who]} kept.`,
    dealMissed: (event) => `We missed our deal with ${SHORT[event.who]}. Miss the next and it ends.`,
    dealEnded: (event) => `${atStart(SHORT[event.who])} has ended our standing deal.`,
    help: (event) => `${atStart(SHORT[event.who])} has sent ships to help us.`,
    letGo: (event) => `We owe ${SHORT[event.who]} nothing now. Calls, orders and deals are closed, and cost no trust.`,
    agentDone: ({ who, task, caught }) => (caught ? `Our agent was caught. ${atStart(SHORT[who])} is calling.`
      : task === 'look' ? `Our agent has seen all of ${SHORT[who]}’s rock. It is in Comms.` : task === 'meddle' ? `${atStart(SHORT[who])}’s turrets sleep for ${SLEEP_DAYS} days.` : `Somebody else will be blamed for our next attack on ${SHORT[who]}.`),
  },
  cues: {
    calling: { name: 'call' }, truceSigned: { name: 'gate' }, dealSigned: { name: 'gate' }, dealKept: { name: 'sell', pitch: 5 }, dealMissed: { name: 'refuse' }, dealEnded: { name: 'refuse' },
    truceBroken: { name: 'refuse', pitch: -4 }, truceEnded: { name: 'siren', pitch: -4 }, help: { name: 'gate', pitch: 3 }, agentDone: { name: 'tap', pitch: 5 },
  },
  urgent(state) {
    const { demands, calls } = state.relations, call = calls.find(({ about }) => about === 'demand');
    return call !== undefined && demands.due !== null && demands.due - state.tick <= 4 * DAY ? `${atStart(SHORT[call.who])} wants an answer within ${days(demands.due - state.tick)}. Open Comms.` : null;
  },
  calm(state) {
    const [call] = state.relations.calls;
    return call === undefined ? null : `${atStart(SHORT[call.who])} is calling. Open Comms to answer.`;
  },
};
