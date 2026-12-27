/**
 * The recorded voices of the key scenes of the new story. The words are always on the screen, and this only speaks them:
 * a voice that is not there, does not load or is turned off changes nothing but the sound.
 *
 * There is one mouth. Whoever begins to speak ends whoever spoke before.
 */
import { taleWords } from '../story/told';
import type { SoundEngine } from './SoundEngine';

/** Seconds that somebody needs to say so much, and to take a breath after it. */
export const spokenIn = (text: string): number => 0.9 + text.length / 15;
/** A voice that has not come after so many milliseconds stays away, because its line has been read by then. */
const LATE = 1200;

type Mouth = Pick<SoundEngine, 'decode' | 'speak' | 'hush'>;

export class Speech {
  /** What the player has set. */
  on = false;
  mouth: Mouth | null = null;
  /** Whether something can be heard just now. Lines that follow each other by themselves wait for it. */
  goesOn = false;
  readonly #urlOf: (id: string) => string | undefined;
  readonly #files = new Map<string, Promise<ArrayBuffer | null>>();
  /** Counts up with every scene part that speaks or falls silent, so that what comes too late is known. */
  #turn = 0;

  constructor(urlOf: (id: string) => string | undefined) { this.#urlOf = urlOf; }

  /** Fetches what will be said in a scene that has just begun, and lets go of the scene before. */
  ready(ids: readonly string[]): void {
    for (const id of this.#files.keys()) if (!ids.includes(id)) this.#files.delete(id);
    if (this.on) for (const id of ids) void this.#file(id);
  }
  /** Says these lines one after another. Null when there is no voice for any of them, and otherwise it tells when they are over. */
  say(ids: readonly string[]): Promise<void> | null {
    this.hush();
    const { mouth } = this, voiced = this.on ? ids.filter((id) => this.#urlOf(id) !== undefined) : [];
    return mouth === null || voiced.length === 0 ? null : this.#say(mouth, voiced, this.#turn);
  }
  hush(): void { this.#turn += 1; this.goesOn = false; this.mouth?.hush(); }

  async #say(mouth: Mouth, ids: readonly string[], turn: number): Promise<void> {
    for (const id of ids) {
      const file = await Promise.race([this.#file(id), new Promise<null>((late) => { setTimeout(late, LATE, null); })]);
      const sound = file === null ? null : await mouth.decode(file);
      if (turn !== this.#turn) return;
      if (sound === null) continue;
      this.goesOn = true;
      await mouth.speak(sound);
      if (turn !== this.#turn) return;
    }
    this.goesOn = false;
  }
  #file(id: string): Promise<ArrayBuffer | null> {
    const url = this.#urlOf(id), known = this.#files.get(id);
    if (url === undefined) return Promise.resolve(null);
    if (known !== undefined) return known;
    const file = fetch(url).then((answer) => (answer.ok ? answer.arrayBuffer() : null)).catch(() => null);
    this.#files.set(id, file);
    // The next time it may be there.
    void file.then((found) => { if (found === null && this.#files.get(id) === file) this.#files.delete(id); });
    return file;
  }
}

export const speech = new Speech((id) => taleWords().voiceUrl(id));
