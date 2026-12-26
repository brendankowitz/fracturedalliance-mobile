import { commandHurt } from '@game/colony';
import { wouldCome } from '@game/joining';
import { homeOf } from '@game/relations';
import { contractOf } from '@game/state';
import { atStart } from '../story/people';
import { shortOf } from '../story/who';
import { nameOf } from './belt';
import type { Tells } from './tells';

/** Winning somebody over, and the place that it makes. */
export const joiningTells: Tells = {
  notes: {
    joined: () => 'Tap a rock to go down to it.',
    raidHeld: ({ held }, state) => { const { held: of = 0 } = contractOf(state).joins ?? {}; return held > of ? 'Nothing of ours fell.' : `Nothing of ours fell. Raids held off: ${held} of ${of}.`; },
  },
  cues: { raidHeld: { name: 'gate' } },
  urgent: (state) => (contractOf(state).joins !== undefined && commandHurt(state) ? 'Our command is damaged. One more hit and we lose. Tap it to repair it.' : null),
  calm(state) {
    const who = contractOf(state).joins?.who, home = who === undefined ? undefined : homeOf(state, who);
    return who === undefined || home === undefined || !wouldCome(state) ? null : `${atStart(shortOf(who, state))} would come if we asked. Open Scan, and tap ${nameOf(state, home.rock)}.`;
  },
};
