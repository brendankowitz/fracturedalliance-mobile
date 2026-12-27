/** The last contract of the new story: the way to the gate, and the harbour pushed in, each with a steady hand and a careless one. */
import { HOT } from '@game/approach';
import { TICKS_PER_SECOND } from '@game/content';
import { nearest } from '@game/push';
import type { GameState } from '@game/state';
import { apply, step } from '@game/step';
import type { GameEvent } from '@game/systems';
import type { Hand } from './crossfire';

/** Seconds until somebody has seen what is new, and how far off the mark their thumb is. */
const HANDS: Readonly<Record<Hand | 'clumsy', { readonly sees: number; readonly off: number }>> = { steady: { sees: 0.45, off: 0.07 }, clumsy: { sees: 0.95, off: 0.17 }, careless: { sees: 2.4, off: 0.3 } };
/** Somebody at the one wheel and the one button. A careless one does not wait for the ferries until somebody has said so, and never lets the seam rest. */
export function pusher(hand: keyof typeof HANDS, seed: number): (state: GameState) => void {
  const { sees, off } = HANDS[hand];
  let mark = 0, seen = 0, n = seed;
  return (state) => {
    const { push } = state.harbour;
    if (push === undefined) return;
    const careless = hand === 'careless', threat = nearest(push);
    if (threat !== undefined && threat.lane !== mark) {
      seen += 1 / TICKS_PER_SECOND;
      if (seen >= sees) { mark = threat.lane; seen = 0; n += 1; apply(state, { type: 'swing', across: mark + off * Math.sin(n * 7.3) }); }
    }
    apply(state, { type: 'sound' });
    const wants = push.phase === 'closing' ? !careless && push.gap < 110 : push.phase === 'clearing' ? careless && push.since < 1 : careless || push.heat < (push.on ? HOT : 0.2);
    if (wants !== push.on) apply(state, { type: 'drive', on: wants });
  };
}
export interface Pushed { readonly state: GameState; readonly seconds: number; readonly events: readonly GameEvent[] }
/** Plays one attempt to its end, whichever that is. */
export function pushIn(state: GameState, hand: keyof typeof HANDS, seed: number): Pushed {
  const plays = pusher(hand, seed), events: GameEvent[] = [];
  let ticks = 0;
  while (state.harbour.push !== undefined && state.harbour.push.phase !== 'resting' && ticks < 600 * TICKS_PER_SECOND) { plays(state); events.push(...step(state)); ticks += 1; }
  return { state, seconds: ticks / TICKS_PER_SECOND, events };
}
