import { friendsOf } from '@game/harbour';
import { taleWords } from '../story/told';
import type { Tells } from './tells';

/** While the call is held open. */
export const lineTells: Tells = {
  notes: {
    shipsMet({ lamp }, state) { const friends = friendsOf(state), who = friends[lamp % Math.max(1, friends.length)]; return who === undefined ? null : taleWords().LINE.met[who]; },
    ferrySent: () => taleWords().LINE.sent,
    ferryThere: () => taleWords().LINE.ferry,
    ferryHit: () => taleWords().LINE.hit,
  },
  cues: { deckHears: { name: 'answer', strength: 0.7 }, lineLaid: { name: 'tap', pitch: 5 }, plugSeen: { name: 'pip', pitch: -7 }, shipsSeen: { name: 'siren', pitch: -3, strength: 0.6 }, nobodyLeft: { name: 'dock', pitch: -9 } },
};
