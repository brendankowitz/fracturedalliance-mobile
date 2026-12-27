/**
 * The recorded voices of the key scenes of the new story. The words are always on the screen, and this only speaks them:
 * a voice that is not there, does not load or is turned off changes nothing but the sound.
 *
 * There is one mouth. Whoever begins to speak ends whoever spoke before.
 */
import { voiceUrl } from '../story/told';
import type { SoundEngine } from './SoundEngine';

/** Seconds that somebody needs to say so much, and to take a breath after it. */
export const spokenIn = (text: string): number => 0.9 + text.length / 15;
/** Milliseconds that a voice may take to come, or the sound to wake up. After that its line has been read, and the next one, which had as long, has to be there almost at once. */
const LATE = 1200, SOON = 100;
/** Milliseconds after its end when a voice has to be over, even if the phone has taken the sound away and nothing says so. */
const OVERDUE = 1500;
/** So many files are fetched at a time: the line that is said, and the next two. More of them would only hold up the first. */
const AT_ONCE = 3;
const wait = (ms: number): Promise<null> => new Promise((over) => { setTimeout(over, ms, null); });

type Mouth = Pick<SoundEngine, 'decode' | 'speak' | 'hush'>;

export class Speech {
  /** What the player has set. */
  on = false;
  mouth: Mouth | null = null;
  /** Whether something can be heard just now. Lines that follow each other by themselves wait for it. */
  goesOn = false;
  readonly #urlOf: (id: string) => string | undefined;
  readonly #files = new Map<string, Promise<ArrayBuffer | null>>();
  /** All that may be said in this scene, from the line that is said now to the one before it. */
  #scene: readonly string[] = [];
  /** Counts up with every scene part that speaks or falls silent, so that what comes too late is known. */
  #turn = 0;

  constructor(urlOf: (id: string) => string | undefined) { this.#urlOf = urlOf; }

  /** Fetches what will be said in a scene that has just begun, in this order, and lets go of the scene before. */
  ready(ids: readonly string[]): void {
    for (const id of this.#files.keys()) if (!ids.includes(id)) this.#files.delete(id);
    this.#fetch(ids);
  }
  /** Whoever taps faster than the files come begins it anew from where they are, and what was skipped comes last. */
  #fetch(scene: readonly string[]): void {
    this.#scene = scene;
    const left = [...scene], next = async (): Promise<void> => { while (this.on && this.#scene === scene) { const id = left.shift(); if (id === undefined) return; await this.#file(id); } };
    for (let n = 0; n < AT_ONCE; n += 1) void next();
  }
  /** Says these lines one after another. Null when there is no voice for any of them, and otherwise it tells when they are over, and whether any of them was heard. */
  say(ids: readonly string[]): Promise<boolean> | null {
    this.hush();
    const { mouth } = this, voiced = this.on ? ids.filter((id) => this.#urlOf(id) !== undefined) : [];
    if (mouth === null || voiced.length === 0) return null;
    const at = this.#scene.indexOf(voiced[0] ?? '');
    if (at < 0) this.ready(voiced); else this.#fetch([...this.#scene.slice(at), ...this.#scene.slice(0, at)]);
    return this.#say(mouth, voiced, this.#turn);
  }
  hush(): void { this.#turn += 1; this.goesOn = false; this.mouth?.hush(); }

  async #say(mouth: Mouth, ids: readonly string[], turn: number): Promise<boolean> {
    let heard = false, until = Date.now() + LATE;
    for (const id of ids) {
      const sound = await Promise.race([this.#file(id).then((file) => (file === null ? null : mouth.decode(file))), wait(Math.max(SOON, until - Date.now()))]);
      if (turn !== this.#turn) return heard;
      if (sound === null) continue;
      this.goesOn = true;
      heard = true;
      await Promise.race([mouth.speak(sound), wait(sound.duration * 1000 + OVERDUE)]);
      if (turn !== this.#turn) return heard;
      // Nothing is left of it but, when it is overdue, a voice that nobody hears, and that would keep the noises down.
      mouth.hush();
      until = Date.now() + LATE;
    }
    this.goesOn = false;
    return heard;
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

export const speech = new Speech(voiceUrl);
