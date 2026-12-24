/** Which moments make a sound. Each system names its own in src/app/tells. */
import type { GameEvent } from '@game/systems';
import { TELLS } from '../tells';

export type CueName = 'tap' | 'refuse' | 'place' | 'built' | 'dig' | 'sell' | 'dock' | 'call' | 'siren' | 'gun' | 'zap' | 'boom' | 'shield' | 'gate' | 'powerCut' | 'roar' | 'cough' | 'whoosh' | 'impact' | 'won' | 'lost';
export interface Cue { readonly name: CueName; readonly pitch?: number; readonly strength?: number }

export function cuesFor(events: readonly GameEvent[]): Cue[] {
  return events.flatMap((event) => {
    if (event.type === 'fired') return [{ name: event.side === 'us' ? 'gun' : 'zap' } satisfies Cue];
    // What is on its way to us is heard before it is here. Our own only hum.
    if (event.type === 'setOff') return event.journey.side === 'us' ? (event.journey.kind === 'freighter' ? [] : [{ name: 'dock', pitch: 5 }]) : event.journey.kind === 'raid' || event.journey.kind === 'missiles' ? [{ name: 'siren' }] : [];
    return TELLS.flatMap(({ cues }) => cues?.[event.type] ?? []);
  });
}
