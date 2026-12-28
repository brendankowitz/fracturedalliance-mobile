/** Which moments make a sound. Each system names its own in src/app/tells. */
import type { GameEvent } from '@game/systems';
import { TELLS } from '../tells';

/** The one short sound that each of them has when they begin to speak. */
export type Own = 'ownMarlow' | 'ownVex' | 'ownOdo' | 'ownElder' | 'ownWren' | 'ownCrew';
export type CueName = 'tap' | 'refuse' | 'place' | 'built' | 'dig' | 'sell' | 'dock' | 'call' | 'ring' | 'chime' | 'sos' | 'answer' | 'siren' | 'horn' | 'gun' | 'zap' | 'boom' | 'shield' | 'gate' | 'powerCut' | 'racks' | 'launch' | 'falling' | 'broadside' | 'vents' | 'ripple' | 'wreck' | 'roar' | 'cough' | 'whoosh' | 'impact' | 'thud' | 'grind' | 'hail' | 'pip' | 'knock' | 'glare' | 'click' | 'won' | 'lost' | Own;
export interface Cue { readonly name: CueName; readonly pitch?: number; readonly strength?: number }

export function cuesFor(events: readonly GameEvent[]): Cue[] {
  return events.flatMap((event) => {
    if (event.type === 'fired') return [{ name: event.side === 'us' ? 'gun' : 'zap' } satisfies Cue];
    // Theirs is a warning, and ours is a joy.
    if (event.type === 'launched') return [{ name: event.side === 'us' ? 'launch' : 'siren', pitch: event.side === 'us' ? 0 : -3 } satisfies Cue];
    // What is on its way to us is heard before it is here. Our own only hum. Missiles and fleets have said so already.
    if (event.type === 'setOff') { const { kind, side } = event.journey; return kind === 'missiles' || kind === 'fleet' ? [] : side === 'us' ? (kind === 'freighter' ? [] : [{ name: 'dock', pitch: 5 }]) : kind === 'raid' ? [{ name: 'siren' }] : []; }
    return TELLS.flatMap(({ cues }) => cues?.[event.type] ?? []);
  });
}

/** What a battle that is only looked at sounds like: the weapons, and what they do. Nobody has to be warned of anything. */
const WEAPONS: ReadonlySet<CueName> = new Set<CueName>(['gun', 'zap', 'boom', 'wreck', 'shield', 'launch', 'racks', 'whoosh', 'falling', 'ripple', 'broadside', 'vents', 'glare']);
/** How loud it is, beside the music. */
const AFAR = 0.6;
/** The battle behind the title. */
export const fromAfar = (events: readonly GameEvent[]): Cue[] => cuesFor(events).filter(({ name }) => WEAPONS.has(name)).map((cue) => ({ ...cue, strength: AFAR * (cue.strength ?? 1) }));
