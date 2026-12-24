/** What a barrage would do, kept for as long as it stays true: the picture asks every frame, and the panel under it asks too. */
import { ahead, foresee, type MissilesLoad, type Outcome } from '@game/barrage';
import type { GameState } from '@game/state';

/** Ticks before a running game is looked at afresh. */
const STALE = 8;
let known: { readonly state: GameState; readonly tick: number; readonly then: GameState; key: string; outcome: Outcome } | null = null;

export function forecast(state: GameState, rock: number, shots: MissilesLoad['shots']): Outcome {
  if (shots.length === 0) return { flat: [], hurt: [], soaked: 0 };
  const key = `${rock}|${shots.map(({ warhead, cell }) => `${warhead}${cell}`).join()}`;
  if (known === null || known.state !== state || state.tick - known.tick >= STALE || state.tick < known.tick) {
    const then = ahead(state);
    known = { state, tick: state.tick, then, key, outcome: foresee(state, rock, shots, then) };
  } else if (known.key !== key) { known.key = key; known.outcome = foresee(state, rock, shots, known.then); }
  return known.outcome;
}
