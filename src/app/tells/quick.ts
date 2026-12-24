import { DAY, ORE } from '@game/content';
import { askOf, aboard, FULL_PAY, MISSES } from '@game/quick';
import { hauler } from '@game/trade';
import type { Tells } from './tells';
import { days } from './words';

export const quickTells: Tells = {
  notes: {
    haulerFull: () => `That is all it asked for. Helion pays ${FULL_PAY} on top.`,
    haulerShort(_, state) {
      const left = MISSES - state.quick.missed;
      return left <= 0 ? 'It left short, and the belt is closed.' : `It left short. ${left === 1 ? 'One more' : 'Two more'} and it is over.`;
    },
  },
  cues: { haulerFull: { name: 'gate' }, haulerShort: { name: 'powerCut' }, giftsOffered: { name: 'call' }, giftTaken: { name: 'built' } },
  urgent(state) {
    if (state.mode !== 'quick' || state.quick.full) return null;
    const clock = hauler(state), ask = askOf(state, state.quick.hauler), hold = aboard(state), left = state.rules.haulerStays * DAY - clock.ticks;
    if (!clock.docked || left > 2 * DAY) return null;
    const short = ask.crates - hold.all;
    return `It leaves in ${days(left)}, ${short > 0 ? `${short} short` : `without its ${ask.some === null ? 'ore' : ORE[ask.some.ore].name.toLowerCase()}`}. Odo sells crates in Trade.`;
  },
};
