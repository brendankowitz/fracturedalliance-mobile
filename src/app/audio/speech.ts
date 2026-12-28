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

/** Waits for so many milliseconds in which the game can be seen, or until it is told to `end`. While it is put away the sound stands still, and so does this, and the sound may take a moment to wake up again. */
function late(ms: number): { readonly late: Promise<'late'>; readonly end: () => void } {
  let end = (): void => undefined;
  const late = new Promise<'late'>((over) => {
    let left = ms, since = 0, clock: ReturnType<typeof setTimeout> | null = null;
    end = () => { if (clock !== null) clearTimeout(clock); document.removeEventListener('visibilitychange', turn); over('late'); };
    const run = (): void => { since = Date.now(); clock = setTimeout(end, left); };
    const turn = (): void => {
      if (document.visibilityState !== 'hidden') { if (clock === null) { left += LATE; run(); } return; }
      if (clock === null) return;
      clearTimeout(clock);
      clock = null;
      left = Math.max(0, left - (Date.now() - since));
    };
    document.addEventListener('visibilitychange', turn);
    if (document.visibilityState !== 'hidden') run();
  });
  return { late, end };
}

type Mouth = Pick<SoundEngine, 'awake' | 'whenAwake' | 'left' | 'decode' | 'speak' | 'hush'>;
/** One line of the scene. It `came` with its file, or with null when there is none to be had. */
interface Line { readonly url: string; readonly came: Promise<ArrayBuffer | null>; readonly give: (file: ArrayBuffer | null) => void; /** Null when it was no use. */ file?: ArrayBuffer | null; stop?: AbortController | undefined }

export class Speech {
  /** What the player has set. */
  on = false;
  mouth: Mouth | null = null;
  /** Whether something can be heard just now. Lines that follow each other by themselves wait for it. */
  goesOn = false;
  readonly #urlOf: (id: string) => string | undefined;
  /** All that may be said in this scene, from the line that is said now to the one before it. */
  #scene = new Map<string, Line>();
  /** Counts up with every scene part that speaks or falls silent, so that what comes too late is known. */
  #turn = 0;
  /** Ends the waiting for what is said now. */
  #enough: (() => void) | null = null;

  constructor(urlOf: (id: string) => string | undefined) { this.#urlOf = urlOf; }

  /** Fetches what will be said in a scene that has just begun, in this order, and lets go of the scene before. */
  ready(ids: readonly string[]): void {
    const before = this.#scene;
    this.#scene = new Map(ids.flatMap((id) => { const line = before.get(id) ?? this.#line(id); return line === null ? [] : [[id, line]]; }));
    for (const [id, line] of before) if (!this.#scene.has(id)) line.stop?.abort();
    this.#fetch();
  }
  /** The scene is over, and nothing more of it is wanted. */
  leave(): void { this.hush(); this.ready([]); }
  /** Says these lines one after another. Null when there is no voice for any of them, and otherwise it tells when they are over, and whether any of them was heard. */
  say(ids: readonly string[]): Promise<boolean> | null {
    this.hush();
    const { mouth } = this, voiced = this.on ? ids.filter((id) => this.#urlOf(id) !== undefined) : [], [first] = voiced;
    if (mouth === null || first === undefined) return null;
    // Whoever taps faster than the files come has it go on from where they are, and what was skipped comes last.
    const all = [...this.#scene.keys()], at = all.indexOf(first), scene = at < 0 ? voiced : [...all.slice(at), ...all.slice(0, at)];
    // What could not be had a moment ago may be there now.
    for (const id of voiced) if (this.#scene.get(id)?.file === null) this.#scene.delete(id);
    this.ready(scene);
    return new Promise((over) => { void this.#say(mouth, voiced, this.#turn, over); });
  }
  hush(): void { this.#turn += 1; this.goesOn = false; this.mouth?.hush(); this.#enough?.(); }

  /** What comes of it, or 'late'. No clock is left running afterwards. */
  async #within<T>(coming: Promise<T> | null, ms: number): Promise<T | 'late' | null> {
    const wait = late(ms);
    this.#enough = wait.end;
    try { return await Promise.race([coming, wait.late]); } finally { wait.end(); if (this.#enough === wait.end) this.#enough = null; }
  }

  /**
   * Whoever waits is told that it is `over` as soon as nothing can be heard. When the sound is asleep all the same, as after
   * a phone call or a long time away, the line on the screen goes on with the tap that wakes it, unless something else is said by then.
   */
  async #say(mouth: Mouth, ids: readonly string[], turn: number, over: (heard: boolean) => void): Promise<void> {
    const gone = (): boolean => turn !== this.#turn;
    let heard = false, until = Date.now() + LATE;
    const sleep = async (): Promise<void> => { this.goesOn = false; over(heard); await mouth.whenAwake(); };
    for (const id of ids) {
      const coming = this.#scene.get(id)?.came.then((file) => (file === null ? null : mouth.decode(file))) ?? null;
      let sound = await this.#within(coming, Math.max(SOON, until - Date.now()));
      while (sound === 'late' && !mouth.awake && !gone()) { await sleep(); if (gone()) break; sound = await this.#within(coming, LATE); }
      if (gone()) break;
      if (sound === null || sound === 'late') continue;
      heard = true;
      this.goesOn = true;
      const ends = mouth.speak(sound);
      for (let { left } = mouth; await this.#within(ends, left * 1000 + OVERDUE) === 'late' && !gone(); { left } = mouth) {
        // It should have been over by now. Unless it has stood still for a while, it is lost.
        if (mouth.awake) { if (mouth.left <= 0 || mouth.left >= left) break; continue; }
        await sleep();
        if (gone()) break;
        this.goesOn = true;
      }
      if (gone()) break;
      // Nothing is left of it but, when it is overdue, a voice that nobody hears, and that would keep the noises down.
      mouth.hush();
      until = Date.now() + LATE;
    }
    if (!gone()) this.goesOn = false;
    over(heard);
  }

  #line(id: string): Line | null {
    const url = this.#urlOf(id);
    if (url === undefined) return null;
    let give: Line['give'] = () => undefined;
    const came = new Promise<ArrayBuffer | null>((there) => { give = there; });
    return { url, came, give };
  }
  /** The first lines of the scene that are not here yet are on their way, and no others. */
  #fetch(): void {
    const due = this.on ? [...this.#scene.values()].filter(({ file }) => file === undefined).slice(0, AT_ONCE) : [];
    for (const line of this.#scene.values()) if (line.stop !== undefined && !due.includes(line)) { line.stop.abort(); line.stop = undefined; }
    for (const line of due) if (line.stop === undefined) void this.#bring(line);
  }
  async #bring(line: Line): Promise<void> {
    const stop = line.stop = new AbortController();
    const file = await fetch(line.url, { signal: stop.signal }).then((answer) => (answer.ok ? answer.arrayBuffer() : null)).catch(() => null);
    if (stop.signal.aborted) return;
    Object.assign(line, { file, stop: undefined });
    line.give(file);
    this.#fetch();
  }
}

export const speech = new Speech(voiceUrl);
