import { digging, stored, storeSize } from '@game/colony';
import { DAY, VAULT_STORE } from '@game/content';
import { goalOf } from '@game/goal';
import { contractOf, type Colony, type GameState } from '@game/state';
import { buyer, canLoad, hauler, staysFor } from '@game/trade';
import { shortOf } from '../story/who';
import { canAdd } from './build';
import type { Tells } from './tells';
import { days, lander } from './words';

/** The fewest crates that are worth opening Trade for while there is time. */
const WORTH_A_TRIP = 3;

/** Whether what is in the store would complete the contract. */
function finishes(state: GameState, colony: Colony): boolean {
  const { goal } = contractOf(state);
  if (goal.kind !== 'ship' && goal.kind !== 'shipOre') return false;
  const { done, of } = goalOf(state), here = goal.kind === 'ship' ? stored(colony) : colony.stores[goal.ore];
  return here > 0 && here >= of - done;
}

export const tradeTells: Tells = {
  notes: { movedIn: (event) => `${event.people === 1 ? '1 new person has' : `${event.people} new people have`} moved in.`, loan: () => '300 credits from Marlow. The next 15 crates are Helion’s.',
    tabOpened: (_, { quick }) => `Upkeep goes on ${quick.scenario === null ? 'Helion’s tab now. Marlow is delighted.' : 'the tab now. Half of what you sell pays it off.'}`, tabPaid: (_, { quick }) => (quick.scenario === null ? 'Helion’s tab is paid. Marlow already misses it.' : 'The tab is paid.'), crewPaid: () => 'The crew is paid again, and pays full rent.' },
  cues: { sold: { name: 'sell' }, bought: { name: 'sell', pitch: -4 }, boughtOre: { name: 'sell', pitch: -4 }, loan: { name: 'sell', pitch: 4 }, docked: { name: 'dock' }, undocked: { name: 'dock', pitch: 3 } },
  urgent(state, colony) {
    const clock = hauler(state);
    // The hauler only calls at Anvil.
    if (colony.rock !== 0) {
      if (stored(colony) < storeSize(colony) || digging(state, colony) === 0) return null;
      return state.belt.routes.some((route) => route.from === colony.rock && route.cargo === 'ore' && !route.sold) ? 'The store is full. The freighter will take some.' : 'The store is full. Send a freighter to Anvil from Scan.';
    }
    // What a mine has dug since the store was emptied can wait for the last day.
    if (buyer(state, colony) === 'hauler' && canLoad(state, colony) && stored(colony) >= (staysFor(state) > DAY && !finishes(state, colony) ? WORTH_A_TRIP : 1)) return `Hauler here for ${days(staysFor(state))}. Open Trade to load it.`;
    if (buyer(state, colony) === 'odo' && stored(colony) >= storeSize(colony)) return `The store is full. ${shortOf('hollum', state)} will take some off your hands: open Trade.`;
    if (stored(colony) < storeSize(colony) || digging(state, colony) === 0) return null;
    // On the last day before it lands, a vault would come too late to be filled.
    return `The store is full. ${clock.ticks > DAY && canAdd(state, colony, 'vault') ? `A vault holds ${VAULT_STORE} more. ` : ''}Next ${lander(state)} in ${days(clock.ticks)}.`;
  },
  calm(state, colony) {
    const clock = hauler(state);
    if (colony.rock !== 0) return clock.docked ? 'The hauler is at Anvil.' : `Next hauler at Anvil in ${days(clock.ticks)}.`;
    return clock.docked ? stored(colony) > 0 ? 'The store is nearly empty. The hauler can wait.' : 'The store is empty. The hauler can wait.' : `Next ${lander(state)} in ${days(clock.ticks)}.`;
  },
};
