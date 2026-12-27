/** What there is to say in the belt that is all ours. */
import { supply } from '@game/colony';
import { DAY } from '@game/content';
import { isOwned, stayCost, wantOut } from '@game/owned';
import { finished } from '@game/state';
import { hauler, staysFor } from '@game/trade';
import type { Tells } from './tells';
import { days } from './words';

export const ownedTells: Tells = {
  notes: {
    peoplePaid: () => 'They have put their bags down. The next hauler goes without them.',
    shut: () => 'Shut. It needs nobody now, and costs nothing.',
    opened: () => 'Open again.',
  },
  cues: { peoplePaid: { name: 'sell', pitch: -4 }, shut: { name: 'powerCut' }, opened: { name: 'built' } },
  urgent(state, colony) {
    if (!isOwned(state)) return null;
    const many = wantOut(state), cost = stayCost(state), clock = hauler(state);
    if (clock.docked && staysFor(state) <= 2 * DAY && !state.owned.paid && state.credits >= cost) return `${many} ${many === 1 ? 'leaves' : 'leave'} in ${days(staysFor(state))}. ${cost} credits would keep them: open Trade.`;
    // Nobody will come to run them, so what matters less has to make room for what matters more.
    const plan = supply(state, colony), idle = colony.buildings.some((b) => finished(b) && !b.hurt && !b.on && b.shut !== true);
    return idle && plan.powerUsed + 1 <= plan.power ? 'Too few people for all of it. Tap a building you can spare, and shut it.' : null;
  },
};
