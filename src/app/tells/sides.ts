import { commandHurt } from '@game/colony';
import { contractOf, dayOf } from '@game/state';
import type { Tells } from './tells';

const WHOSE = { hollum: 'Odo’s', grund: 'The Elder’s' } as const;

/** It comes on day 3, and is spoken of until this one. */
const SILO_DAYS = 8;

/** The war between the Elder and Odo. */
export const sidesTells: Tells = {
  notes: {
    sided: ({ ally }) => ({ hollum: 'The Elder hangs up. It takes a while, and it is very quiet.', grund: 'Odo hangs up. Then he calls back, and hangs up again.', nobody: 'Both lines go dead at once. At least they agree on something.' })[ally],
    loanHere: ({ what }, { sides: { waits } }) => (waits.ships.length > 0 ? 'Ships have come for us, but every berth is taken. Some wait for one.' : what === 'ships' ? 'Ships have come for us. They wait under Fleet.' : 'A silo has come for us. Put it up on the rock, and it is loaded.'),
    walls: ({ who, left }) => (left === 0 ? `${WHOSE[who]} last wall is down. Now hit the command itself.` : `${WHOSE[who]} walls hold. ${left} more ${left === 1 ? 'hit' : 'hits'}.`),
  },
  cues: { sided: { name: 'dock', pitch: -4 }, loanHere: { name: 'built', pitch: 3 } },
  urgent: (state) => (contractOf(state).sides !== undefined && commandHurt(state) ? 'Our command is damaged. One more hit and we lose. Tap it to repair it.' : null),
  // Whoever wants peace has been told that they need not, and nobody else has to hear it all through the war.
  calm: (state) => (state.sides.crated && state.sides.ally !== 'nobody' && state.quick.free.includes('silo') && dayOf(state) <= SILO_DAYS ? 'The silo we were lent costs nothing. Put it up on the rock.' : null),
};
