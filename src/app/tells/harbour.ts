import { isAtHarbour } from '@game/harbour';
import { ORE } from '@game/content';
import { enginesOn } from '@game/move';
import { contractOf } from '@game/state';
import { atStart } from '../story/people';
import { shortOf } from '../story/who';
import type { Tells } from './tells';

/** At the gate once more, after it has cost us something. */
export const BACK = 'We are at the gate again. What stands, stands. The rest can be built again before the next try.';

/** The way to the harbour, who comes along, and what waits at its gate. */
export const harbourTells: Tells = {
  notes: {
    friendsHere: ({ who }, state) => `${atStart(who.map((each) => shortOf(each, state)).join(' and '))} ${who.length === 1 ? 'has' : 'have'} sent ships. They fight for us.`,
    friendGave: ({ who, credits, ore, crates }, state) => (credits === 0 && crates === 0 ? null : `${atStart(shortOf(who, state))} sent us ${credits > 0 ? `${credits} credits` : `${crates} ${ORE[ore].name.toLowerCase()}`}.`),
    backAtTheGate: () => BACK,
  },
  cues: { friendsHere: { name: 'gate', pitch: 3 }, friendGave: { name: 'sell' }, atTheGate: { name: 'dock', pitch: -4 }, evidencePlayed: { name: 'gate' }, street: { name: 'gate', pitch: 5 } },
  calm(state) {
    const { harbour: { phase }, burn: { flight } } = state;
    if (contractOf(state).harbour === undefined) return null;
    if (phase === 'gate') return 'We lie at the harbour gate. No day is counted. Go back to the gate when we are ready.';
    if (isAtHarbour(state) || flight !== null) return null;
    return enginesOn(state) === 0 ? 'Anvil has to fly to the harbour. Build a rock engine.' : 'Open Scan, tap the harbour, and take the whole rock there.';
  },
};
