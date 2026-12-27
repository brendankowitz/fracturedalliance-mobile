import { DAY, ORE } from '@game/content';
import { orderOf, type Order } from '@game/orders';
import type { GameState } from '@game/state';
import { atStart } from '../story/people';
import { shortOf } from '../story/who';
import type { Tells } from './tells';
import { days } from './words';

/** Those that can be seen in Comms. */
const shown = (state: GameState): Order[] => state.orders.open.filter((order) => orderOf(state, order.who) === order);

export const ordersTells: Tells = {
  notes: {
    ordered: (event, state) => `${atStart(shortOf(event.who, state))} has an order for us. Open Comms.`,
    orderFilled: (event, state) => `Order filled! ${atStart(shortOf(event.who, state))} paid ${event.pay} credits.`,
    orderMissed: (event, state) => `${atStart(shortOf(event.who, state))}’s order ran out. ${event.small === true ? 'It was a small one.' : 'That cost 1 trust.'}`,
  },
  cues: { sent: { name: 'sell' }, orderFilled: { name: 'built', pitch: 4 }, orderMissed: { name: 'refuse' } },
  urgent(state) {
    const [{ stores }] = state.rocks, soon = shown(state).sort((a, b) => a.due - b.due).find(({ due, ore }) => due - state.tick <= 8 * DAY && stores[ore] > 0);
    return soon === undefined ? null : `${atStart(shortOf(soon.who, state))}’s order runs out in ${days(soon.due - state.tick)}. Load it in Comms.`;
  },
  calm(state) {
    const [{ stores }] = state.rocks, ready = shown(state).find(({ ore, sent, crates }) => stores[ore] >= Math.min(5, crates - sent));
    return ready === undefined ? null : `${stores[ready.ore]} ${ORE[ready.ore].name.toLowerCase()} in the store. Load it for an order in Comms.`;
  },
};
