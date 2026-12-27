import { commandHurt } from '@game/colony';
import { joinLacks, wouldCome } from '@game/joining';
import { homeOf } from '@game/relations';
import { contractOf, type GameState } from '@game/state';
import { atStart } from '../story/people';
import { shortOf } from '../story/who';
import { nameOf } from './belt';
import type { Tells } from './tells';

/** What to do about whoever would come if we asked, or what that waits for. Null while they would not. `ask` says how to. */
export function askThem(state: GameState, ask: (rock: string, who: string) => string): string | null {
  const who = contractOf(state).joins?.who, home = who === undefined ? undefined : homeOf(state, who);
  if (who === undefined || home === undefined || !wouldCome(state)) return null;
  const waits = joinLacks(state, home.rock, 'asked'), them = atStart(shortOf(who, state));
  return waits === null ? ask(nameOf(state, home.rock), them) : `${them} would come. ${waits}.`;
}

/** Winning somebody over, and the place that it makes. */
export const joiningTells: Tells = {
  notes: {
    joined: () => 'Tap a rock to go down to it.',
    // Once there are enough, one more says nothing new.
    raidHeld: ({ held }, state) => { const { held: of = 0, who } = contractOf(state).joins ?? {}; return who === undefined || held > of ? null : `That is ${held} of ${of}. ${atStart(shortOf(who, state))} saw it.`; },
    raidMissed: ({ fell }, state) => (state.joining.held >= (contractOf(state).joins?.held ?? 0) ? null : `That one does not count: we lost ${fell} buildings.`),
  },
  cues: { raidHeld: { name: 'gate' } },
  urgent: (state) => (contractOf(state).joins !== undefined && commandHurt(state) ? 'Our command is damaged. One more hit and we lose. Tap it to repair it.' : null),
  calm: (state) => askThem(state, (rock, who) => `${who} would come if we asked. Open Scan, and tap ${rock}.`),
};
