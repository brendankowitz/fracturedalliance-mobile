import { contractOf } from '@game/state';
import { taleWords } from '../story/told';
import type { Tells } from './tells';

/** The court at the end of a contract of the new story. */
export const stormTells: Tells = {
  notes: { choice: () => taleWords().STORM.notes.choice, courtAsked: () => taleWords().STORM.notes.courtAsked, courtStormed: () => taleWords().STORM.notes.courtStormed, courtOpen: () => taleWords().STORM.notes.courtOpen },
  cues: { choice: { name: 'gate', pitch: -5 }, courtAsked: { name: 'place' }, courtStormed: { name: 'siren', pitch: 5 }, courtOpen: { name: 'dock', pitch: -4 } },
  calm(state) {
    const { phase } = state.storm;
    if (phase !== 'choice' && phase !== 'guard' && phase !== 'open') return null;
    return taleWords().STORM.advice[phase === 'guard' ? contractOf(state).storm ?? 'ships' : phase];
  },
};
