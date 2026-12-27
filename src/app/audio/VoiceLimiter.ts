/**
 * Which cues actually get to sound. Time here is the audio clock, not the simulation's, so the
 * game at 2× is no louder or busier than at 1× — it only has more to choose from.
 */
import type { CueName } from './cues';

/** The most cues allowed to overlap when they are the ordinary business of a fight. */
export const MAX_VOICES = 6;
/** Room kept above that for the things a player must not miss. */
export const MAX_VOICES_WITH_ALERTS = 9;

const ALERTS: ReadonlySet<CueName> = new Set<CueName>(['siren', 'call', 'ring', 'chime', 'sos', 'answer', 'boom', 'powerCut', 'broadside', 'launch', 'won', 'lost', 'roar', 'cough', 'impact', 'thud', 'grind', 'knock', 'glare', 'click', 'ownMarlow', 'ownVex', 'ownOdo', 'ownElder', 'ownWren', 'ownCrew']);

/** Seconds before the same cue may sound again. Longest for the ones a busy board repeats most. */
const GAPS: Partial<Record<CueName, number>> = { dig: 0.35, gun: 0.09, zap: 0.12, boom: 0.12, sell: 0.07, siren: 2, falling: 0.2, wreck: 0.15, ripple: 0.12, racks: 0.5, launch: 1, roar: 0.5, whoosh: 0.2, ownMarlow: 4, ownVex: 4, ownOdo: 4, ownElder: 4, ownWren: 4, ownCrew: 4 };
const DEFAULT_GAP = 0.05;

export function isAlert(name: CueName): boolean {
  return ALERTS.has(name);
}

export function gapOf(name: CueName): number {
  return GAPS[name] ?? DEFAULT_GAP;
}

export class VoiceLimiter {
  readonly #last = new Map<CueName, number>();
  #endings: number[] = [];

  /** True if the cue may sound now, in which case it is counted as sounding. */
  admit(name: CueName, now: number, seconds: number): boolean {
    const last = this.#last.get(name);
    if (last !== undefined && now - last < gapOf(name)) return false;

    this.#endings = this.#endings.filter((end) => end > now);
    if (this.#endings.length >= (isAlert(name) ? MAX_VOICES_WITH_ALERTS : MAX_VOICES)) return false;

    this.#last.set(name, now);
    this.#endings.push(now + seconds);
    return true;
  }

  reset(): void {
    this.#last.clear();
    this.#endings = [];
  }
}
