/** Which moments make a sound. */
import type { GameEvent } from '@game/systems';

export type CueName = 'tap' | 'refuse' | 'place' | 'built' | 'dig' | 'sell' | 'dock' | 'call' | 'siren' | 'gun' | 'zap' | 'boom' | 'shield' | 'gate' | 'powerCut' | 'won' | 'lost';
export interface Cue { readonly name: CueName; readonly pitch?: number; readonly strength?: number }

const FOR: Partial<Record<GameEvent['type'], Cue>> = {
  placed: { name: 'place' }, built: { name: 'built' }, repaired: { name: 'built', pitch: 3 }, scrapped: { name: 'place', pitch: -5 },
  dug: { name: 'dig' }, sold: { name: 'sell' }, bought: { name: 'sell', pitch: -4 }, loan: { name: 'sell', pitch: 4 }, docked: { name: 'dock' }, undocked: { name: 'dock', pitch: 3 },
  raid: { name: 'siren' }, alert: { name: 'siren', pitch: 2 }, hit: { name: 'boom' }, destroyed: { name: 'boom', pitch: -5 }, shipDown: { name: 'boom', pitch: 4 },
  shielded: { name: 'shield' }, powerCut: { name: 'powerCut' }, won: { name: 'won' }, lost: { name: 'lost' },
};
export function cuesFor(events: readonly GameEvent[]): Cue[] {
  return events.flatMap((event) => {
    if (event.type === 'fired') return [{ name: event.side === 'us' ? 'gun' : 'zap' } satisfies Cue];
    const cue = FOR[event.type];
    return cue === undefined ? [] : [cue];
  });
}
