import { digging, stored, storeSize } from '@game/colony';
import { DAY } from '@game/content';
import { buyer, canLoad, hauler } from '@game/trade';
import type { Tells } from './tells';
import { days } from './words';

export const tradeTells: Tells = {
  notes: { movedIn: (event) => `${event.people === 1 ? '1 new person has' : `${event.people} new people have`} moved in.`, loan: () => '300 credits from Marlow. The next 15 crates are Helion’s.',
    tabOpened: () => 'Upkeep goes on Helion’s tab now. Marlow is delighted.', tabPaid: () => 'Helion’s tab is paid. Marlow already misses it.', crewPaid: () => 'The crew is paid again, and pays full rent.' },
  cues: { sold: { name: 'sell' }, bought: { name: 'sell', pitch: -4 }, boughtOre: { name: 'sell', pitch: -4 }, loan: { name: 'sell', pitch: 4 }, docked: { name: 'dock' }, undocked: { name: 'dock', pitch: 3 } },
  urgent(state, colony) {
    const clock = hauler(state);
    // The hauler only calls at Anvil.
    if (colony.rock !== 0) {
      if (stored(colony) < storeSize(colony) || digging(state, colony) === 0) return null;
      return state.belt.routes.some((route) => route.from === colony.rock && route.cargo === 'ore' && !route.sold) ? 'The store is full. The freighter will take some.' : 'The store is full. Send a freighter to Anvil from Scan.';
    }
    if (canLoad(state, colony) && stored(colony) > 0) return `Hauler here for ${days(state.rules.haulerStays * DAY - clock.ticks)}. Open Trade to load it.`;
    if (buyer(state, colony) === 'odo' && stored(colony) >= storeSize(colony)) return 'The store is full. Odo will take some off your hands: open Trade.';
    return stored(colony) >= storeSize(colony) && digging(state, colony) > 0 ? `The store is full. Next hauler in ${days(clock.ticks)}.` : null;
  },
  calm(state, colony) {
    const clock = hauler(state);
    if (colony.rock !== 0) return clock.docked ? 'The hauler is at Anvil.' : `Next hauler at Anvil in ${days(clock.ticks)}.`;
    return clock.docked ? 'The store is empty. The hauler can wait.' : `Next hauler in ${days(clock.ticks)}.`;
  },
};
