import { colonyAt, contractOf } from '@game/state';
import { taleWords } from '../story/told';
import { battleLine } from './fleet';
import type { Tells } from './tells';

/** The court at the end of a contract of the new story. */
export const stormTells: Tells = {
  notes: { choice: () => taleWords().STORM.notes.choice, courtAsked: () => taleWords().STORM.notes.courtAsked, courtStormed: () => taleWords().STORM.notes.courtStormed, courtOpen: () => taleWords().STORM.notes.courtOpen, packedUp: () => taleWords().STORM.notes.packedUp },
  cues: { choice: { name: 'gate', pitch: -5 }, courtAsked: { name: 'place' }, courtStormed: { name: 'siren', pitch: 5 }, courtOpen: { name: 'dock', pitch: -4 }, packedUp: { name: 'powerCut', pitch: 3 } },
  calm(state) {
    const { phase, rock } = state.storm, court = rock === null ? undefined : colonyAt(state, rock);
    if (phase !== 'choice' && phase !== 'guard' && phase !== 'open') return null;
    if (phase === 'guard' && court?.ships.some(({ side }) => side === 'us') === true) return battleLine(state, court);
    if (phase === 'guard' && state.belt.journeys.some(({ side, to }) => side === 'us' && to === rock)) return taleWords().STORM.advice.underWay;
    if (phase === 'guard' && contractOf(state).storm === 'ships' && state.fleet.ships.some(({ whole }) => whole < 1)) return taleWords().STORM.advice.mend;
    return taleWords().STORM.advice[phase === 'guard' ? contractOf(state).storm ?? 'ships' : phase];
  },
};
