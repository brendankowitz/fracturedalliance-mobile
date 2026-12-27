/** What there is to say in the belt where four peoples come to trade. */
import { DAY, ODO, ORE } from '@game/content';
import { FULL_PAY, isLast, isPatches, isPressing, staysHome, SUPPER, type News, type Order, type People } from '@game/patches';
import type { GameState } from '@game/state';
import { hauler, staysFor } from '@game/trade';
import { where } from '../where';
import type { Tells } from './tells';
import { days } from './words';

/** What each is called in the middle of a sentence. Ours are the people of the patch next door. */
export const PEOPLE_HERE: Readonly<Record<People, string>> = { kryll: 'Chelk', hollum: 'Hollum', grund: 'Grund', us: 'neighbours' };
const The = (who: People): string => `The ${PEOPLE_HERE[who]}`;

function told({ who, what, help }: News): string {
  switch (what) {
    case 'short': return `${The(who)} went home short. Once more, and they stay there.`;
    case 'home': return `${The(who)} stay at home now, until a bigger order is filled.`;
    case 'help': case 'again': {
      if (help === undefined) return '';
      if ('credits' in help) return `${The(who)} ${who === 'hollum' ? 'had no room for their people here' : who === 'us' ? 'found no ground to build on' : 'found no seam to fill up'}, and left ${help.credits} credits.`;
      if ('guard' in help) return `${The(who)} will send 2 ships to help in the next raid.`;
      if ('people' in help) return `${help.people} people came with the ${PEOPLE_HERE[who]}.`;
      return who === 'grund' ? `${The(who)} filled up a seam ${where(help.cell)}.` : `${The(who)} put up a building ${where(help.cell)}.`;
    }
  }
}

const left = ({ crates, aboard }: Order): number => crates - aboard;
const amount = (order: Order): string => `${left(order)} ${ORE[order.ore].name.toLowerCase()}`;
/** The one that matters most: whoever would end it, then whoever has been left short, and never one that is full. */
function pressing(state: GameState): Order | undefined {
  const weight = (order: Order): number => (order.who === null ? 1 : isLast(state, order.who) ? 3 : isPressing(state, order) ? 2 : staysHome(state, order.who) ? 0 : 1);
  return state.patches.orders.filter((order) => left(order) > 0).sort((a, b) => weight(b) - weight(a))[0];
}
const threat = (state: GameState, order: Order): string => (order.who === null || !isPressing(state, order) ? '' : isLast(state, order.who) ? ', or the belt is lost' : ', or they stay at home');

export const patchesTells: Tells = {
  notes: {
    shipFull: ({ who }) => (who === null ? `Enough for everybody. Supper is on. ${FULL_PAY} credits on top.` : `${The(who)} have all they came for, and pay ${FULL_PAY} on top.`),
    shipsLeft: ({ news }) => news.map(told).join(' '),
    supperOver: ({ held }) => (held ? 'Supper was held. Everybody is patient again.' : 'There was not enough for supper. Everybody was very polite about it.'),
  },
  cues: { shipFull: { name: 'gate' }, supperOver: { name: 'gate', pitch: 3 } },
  urgent(state, colony) {
    if (!isPatches(state) || !hauler(state).docked) return null;
    const { orders } = state.patches, ready = orders.find((order) => left(order) > 0 && colony.stores[order.ore] >= left(order)), next = pressing(state);
    if (ready !== undefined) return `You have the ${amount(ready)} for ${ready.who === null ? 'supper' : `the ${PEOPLE_HERE[ready.who]}`}: open Trade.`;
    if (next === undefined || staysFor(state) > 2 * DAY) return null;
    const time = days(staysFor(state)), risk = threat(state, next);
    // Never more than two lines, or the panel for trade has no room under it on a small phone.
    if (risk !== '' && next.who !== null) return `${The(next.who)} want ${amount(next)} in ${time}${risk}.`;
    return `They leave in ${time}. ${next.who === null ? 'Supper still wants' : `${The(next.who)} still want`} ${amount(next)}.`;
  },
  calm(state, colony) {
    if (!isPatches(state)) return null;
    const { patches: { orders, visit } } = state, next = pressing(state), clock = hauler(state);
    if (next === undefined) return clock.docked ? 'Everybody has what they came for.' : null;
    if (threat(state, next) !== '' && next.who !== null) return `${The(next.who)} want ${amount(next)}${threat(state, next)}.`;
    if (!clock.docked && visit % SUPPER === 0) return `Odo’s supper in ${days(clock.ticks)}. All four come, for ${orders[0]?.crates ?? 0} verdite.`;
    // He sells no less than so many at once.
    const { stock } = state.quick, lots = orders.reduce((sum, order) => sum + Math.ceil(Math.max(0, left(order) - colony.stores[order.ore]) / ODO.lot), 0);
    const odo = stock >= lots * ODO.lot ? ' Odo sells what you lack.' : stock >= ODO.lot ? ` Odo has ${stock} crates to sell.` : '';
    return clock.docked ? `The ships are here for ${days(staysFor(state))}.${odo}` : `The next ships come in ${days(clock.ticks)}.`;
  },
};
