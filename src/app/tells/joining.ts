import { contractOf } from '@game/state';
import type { Tells } from './tells';

/** Winning somebody over, and the place that it makes. */
export const joiningTells: Tells = {
  notes: {
    joined: () => 'Tap a rock to go down to it.',
    raidHeld: ({ held }, state) => { const { held: of = 0 } = contractOf(state).joins ?? {}; return held > of ? 'Nothing of ours fell.' : `Nothing of ours fell. Raids held off: ${held} of ${of}.`; },
  },
  cues: { raidHeld: { name: 'gate' } },
};
