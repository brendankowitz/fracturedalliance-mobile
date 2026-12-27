import { harbourRock, isAtHarbour } from '@game/harbour';
import { ORE } from '@game/content';
import { enginesOn } from '@game/move';
import { contractOf } from '@game/state';
import { atStart } from '../story/people';
import { shortOf } from '../story/who';
import { nameOf } from './belt';
import type { Tells } from './tells';

/** The way to the harbour, who comes along, and what waits at its gate. */
export const harbourTells: Tells = {
  notes: {
    friendsHere: ({ who }, state) => `${atStart(who.map((each) => shortOf(each, state)).join(' and '))} ${who.length === 1 ? 'has' : 'have'} sent ships. They fight for us.`,
    friendGave: ({ who, credits, ore, crates }, state) => (credits === 0 && crates === 0 ? null : `${atStart(shortOf(who, state))} sent us ${credits > 0 ? `${credits} credits` : `${crates} ${ORE[ore].name.toLowerCase()}`}.`),
    backAtTheGate: () => 'We are at the gate again. Nothing is lost for good.',
  },
  cues: { friendsHere: { name: 'gate', pitch: 3 }, friendGave: { name: 'sell' }, atTheGate: { name: 'dock', pitch: -4 }, evidencePlayed: { name: 'gate' }, street: { name: 'gate', pitch: 5 } },
  calm(state) {
    const { harbour: { phase }, burn: { flight } } = state, there = harbourRock(state);
    if (contractOf(state).harbour === undefined || there === undefined) return null;
    if (phase === 'gate') return 'We lie at the harbour gate. No day is counted. Go back to the gate when we are ready.';
    if (isAtHarbour(state) || flight !== null) return null;
    return enginesOn(state) === 0 ? 'Anvil has to fly to the harbour. Build a rock engine.' : `Open Scan, tap ${nameOf(state, there.id)}, and take the whole rock there.`;
  },
};
