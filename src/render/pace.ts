/** How finely a slow phone draws. Only the canvas gets coarser: the panels are the browser's, and stay sharp. */

/** Parts of the finest picture this phone gets. */
export const FINENESS = [1, 0.8, 0.65] as const;
/** Judged by the middle one of so many frames, so that a single hitch counts for nothing. */
const WINDOW = 60;
/** Frames of 45 a second and fewer are slow. Those of 55 and more leave room. Between them everything stays as it is. */
const SLOW_MS = 22, FAST_MS = 18;
/** How many slow windows in a row it takes to get coarser, and how many fast ones to try being finer. */
const PATIENCE = 2, TRUST = 15;
/** A coarser picture that does not take a tenth off each frame was not what made it slow, and only looks worse. */
const HELPS = 0.9;
const TRIES = 2;
/** A picture this much slower than when coarser was no help is another matter, and may be tried again. */
const WORSE = 1.3;
/** The clock stood still, or the phone was busy with something else. */
const HITCH_MS = 250;

export class Pace {
  #step = 0;
  #frames: number[] = [];
  #slow = 0;
  #fast = 0;
  /** What a frame took before the picture got coarser, until it is known whether that helped. */
  #before: number | null = null;
  /** How often each step has turned out to be too much. */
  readonly #failed = FINENESS.map(() => 0);
  /** How often drawing coarser was no help. */
  #useless = 0;
  /** What a frame took then. */
  #vain = 0;

  /** Takes the time of one frame at full speed. Returns how fine to draw from now on, or null when nothing changes. */
  frame(ms: number): number | null {
    if (ms > HITCH_MS) return null;
    this.#frames.push(ms);
    if (this.#frames.length < WINDOW) return null;
    const middle = this.#frames.sort((a, b) => a - b)[WINDOW / 2] ?? 0, before = this.#before;
    this.#frames = [];
    this.#before = null;
    if (before !== null && middle > before * HELPS) {
      this.#useless += 1;
      this.#vain = Math.max(before, middle);
      this.#failed[this.#step - 1] = (this.#failed[this.#step - 1] ?? 1) - 1;
      return this.#go(this.#step - 1);
    }
    this.#slow = middle > SLOW_MS ? this.#slow + 1 : 0;
    this.#fast = middle < FAST_MS ? this.#fast + 1 : 0;
    if (this.#slow >= PATIENCE && this.#useless >= TRIES && middle > this.#vain * WORSE) this.#useless = 0;
    // A raid may have begun just then and hidden that it did help. So there is a second try, once things have settled.
    if (this.#slow >= (this.#useless === 0 ? PATIENCE : TRUST) && this.#useless < TRIES && this.#step < FINENESS.length - 1) {
      this.#before = middle;
      this.#failed[this.#step] = (this.#failed[this.#step] ?? 0) + 1;
      return this.#go(this.#step + 1);
    }
    // What was too much twice is not tried a third time, or the picture would go to and fro.
    if (this.#fast >= TRUST && this.#step > 0 && (this.#failed[this.#step - 1] ?? 0) < TRIES) return this.#go(this.#step - 1);
    return null;
  }
  #go(step: number): number {
    this.#step = step;
    this.#slow = this.#fast = 0;
    return FINENESS[step] ?? 1;
  }
  /** Forgets a half-filled window, when the picture has not been drawn at full speed. */
  rest(): void { this.#frames = []; }
}
