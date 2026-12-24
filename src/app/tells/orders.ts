import { DAY, ORE } from '@game/content';
import { SHORT, atStart } from '../story/people';
import type { Tells } from './tells';
import { days } from './words';

export const ordersTells: Tells = {
  notes: {
    ordered: (event) => `${atStart(SHORT[event.who])} has an order for us. Open Comms.`,
    outbid: (event) => `${atStart(SHORT[event.who])} heard about the other buyer, and now pays ${event.pay}.`,
    orderFilled: (event) => `Order filled! ${atStart(SHORT[event.who])} paid ${event.pay} credits.`,
    orderMissed: (event) => `${atStart(SHORT[event.who])}’s order ran out. That cost 1 trust.`,
  },
  cues: { sent: { name: 'sell' }, orderFilled: { name: 'built', pitch: 4 }, orderMissed: { name: 'refuse' } },
  urgent(state) {
    const [{ stores }] = state.rocks, soon = [...state.orders.open].sort((a, b) => a.due - b.due).find(({ due, ore }) => due - state.tick <= 8 * DAY && stores[ore] > 0);
    return soon === undefined ? null : `${atStart(SHORT[soon.who])}’s order runs out in ${days(soon.due - state.tick)}. Load it in Comms.`;
  },
  calm(state) {
    const [{ stores }] = state.rocks, ready = state.orders.open.find(({ ore, sent, crates }) => stores[ore] >= Math.min(5, crates - sent));
    return ready === undefined ? null : `${stores[ready.ore]} ${ORE[ready.ore].name.toLowerCase()} in the store. Load it for an order in Comms.`;
  },
};
