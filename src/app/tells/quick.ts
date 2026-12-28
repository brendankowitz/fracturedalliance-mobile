import { DAY, DRILL, ORE } from '@game/content';
import { askOf, aboard, canDeepen, drillCost, FULL_PAY, MISSES } from '@game/quick';
import { hauler, staysFor } from '@game/trade';
import type { Tells } from './tells';
import { days } from './words';

export const quickTells: Tells = {
  notes: {
    drilled: () => `Deeper down. That mine digs ${DRILL.crates} more a day now.`,
    haulerFull: () => `That is all it asked for. Helion pays ${FULL_PAY} on top.`,
    haulerShort(_, state) {
      const left = MISSES - state.quick.missed;
      return left <= 0 ? 'It left short, and the belt is closed.' : `It left short. ${left === 1 ? 'One more' : 'Two more'} and it is over.`;
    },
  },
  cues: { drilled: { name: 'built', pitch: -5 }, haulerFull: { name: 'gate' }, haulerShort: { name: 'powerCut' }, giftsOffered: { name: 'call' }, giftTaken: { name: 'built' } },
  urgent(state) {
    // The two belts after the new story ask for no amount.
    if (state.mode !== 'quick' || state.quick.scenario !== null || state.quick.full) return null;
    const clock = hauler(state), ask = askOf(state, state.quick.hauler), hold = aboard(state), left = staysFor(state);
    if (!clock.docked || left > 2 * DAY) return null;
    const short = ask.crates - hold.all;
    return `It leaves in ${days(left)}, ${short > 0 ? `${short} short` : `without its ${ask.some === null ? 'ore' : ORE[ask.some.ore].name.toLowerCase()}`}. Odo sells crates in Trade.`;
  },
  calm(state, colony) {
    const { freeDrills } = state.quick, cost = drillCost(state);
    if ((cost > 0 && state.credits < cost + 200) || !colony.buildings.some((mine) => canDeepen(state, colony, mine))) return null;
    if (freeDrills > 0) return `${freeDrills === 1 ? 'A free deep drill is' : `${freeDrills} free deep drills are`} waiting. Tap a mine.`;
    return state.quick.hauler > 4 ? `Money to spare? Tap a mine: a deep drill costs ${cost}.` : null;
  },
};
