/**
 * The noises as they are meant to be. They lie in one file, design/sounds/effects.pack, which tools/sounds/pack.py puts together from
 * what our own code there has rendered. It is fetched once the player has let the sound begin, and taken apart here. Until a noise is
 * there, and whenever it cannot be had, its recipe in synth.ts is played, so nothing is ever silent.
 */
import packed from '../../../design/sounds/effects.pack?url';
import type { Cue, CueName } from './cues';
import type { SoundEngine } from './SoundEngine';

/** What is heard in the first minutes is decoded first, in this order, unless something else is wanted sooner. The others follow. */
const FIRST: readonly CueName[] = ['tap', 'answer', 'chime', 'ring', 'place', 'dig', 'built', 'sell', 'dock', 'refuse', 'gate', 'siren', 'gun', 'zap', 'boom', 'shield', 'wreck', 'call'];
/** So many are decoded at a time, so that a phone has breath for the rest of the game. */
const AT_ONCE = 3;
/** Milliseconds that decoding may take before it counts as lost, and until what is missing is tried again. */
const LOST = 10_000, AGAIN = 30_000;
/** Milliseconds that the pack may take to come, on a slow line too. */
const TOO_LATE = 120_000;
/** What could not be decoded so many times is no sound, and what came so many times and was no pack will not be one. */
const TRIES = 3;
/** What is quieter than this is silence. */
const SILENCE = 0.002;
/** Whoever speaks begins once the line has opened. */
const AFTER_THE_LINE = 0.16;
/** These are played one over the other, so that they never stop. They have no beginning and no end, and go round every `round` seconds. Each breath is cut out of them here, so that it lasts as long at every pitch. */
const STEADY: Partial<Readonly<Record<CueName, { readonly seconds: number; readonly fade: number; readonly round: number }>>> = {
  roar: { seconds: 1.5, fade: 0.5, round: 2.4 },
  grind: { seconds: 2, fade: 0.7, round: 2.8 },
};
/** Where the round begins. Before it is what the encoder put there. */
const ROUND_FROM = 0.1;

/** One of the ways in which a cue can sound: the part of the file that can be heard. */
export interface Take { readonly sound: AudioBuffer; readonly from: number; readonly long: number }

/** An mp3 begins with a few hundredths of a second of silence, which its encoder needs. Not every browser takes it away, and a tap has to sound at once. */
function takeOf(sound: AudioBuffer): Take | null {
  const samples = sound.getChannelData(0), heard = (at: number): boolean => Math.abs(samples[at] ?? 0) > SILENCE;
  let first = 0, last = samples.length - 1;
  while (first <= last && !heard(first)) first += 1;
  while (last > first && !heard(last)) last -= 1;
  return first > last ? null : { sound, from: first / sound.sampleRate, long: (last + 1 - first) / sound.sampleRate };
}
const turnOf = (name: CueName): number => { const at = FIRST.indexOf(name); return at < 0 ? FIRST.length : at; };
const bendOf = ({ pitch = 0 }: Cue): number => 2 ** (pitch / 12);

/** Something that is still to be decoded. */
interface Raw { readonly name: CueName; readonly file: ArrayBuffer; tries: number }
/** Takes the pack apart. Throws when it is not one, or not a whole one. */
export function unpack(pack: ArrayBuffer): Raw[] {
  const head = new DataView(pack), long = head.getUint32(4, true), from = 8 + long;
  if (head.getUint32(0) !== 0x41414658 || from > pack.byteLength) throw new Error('This is no pack');
  const index = JSON.parse(new TextDecoder().decode(new Uint8Array(pack, 8, long))) as Readonly<Record<string, readonly (readonly [number, number])[]>>;
  return Object.entries(index).flatMap(([name, takes]) => takes.map(([at, bytes]) => {
    if (!Number.isInteger(at) || !Number.isInteger(bytes) || at < 0 || bytes <= 0 || from + at + bytes > pack.byteLength) throw new Error(`The pack does not hold ${name}`);
    return { name: name as CueName, file: pack.slice(from + at, from + at + bytes), tries: 0 };
  })).sort((a, b) => turnOf(a.name) - turnOf(b.name));
}

/** Whoever decodes. `sleeps` counts up whenever the sound falls asleep or its context is closed, and what was being decoded then may never come. */
type Ear = Pick<SoundEngine, 'awake' | 'whenAwake' | 'decode' | 'sleeps'>;

export class Sounds {
  /** They outlive the context that decoded them, so the pack is fetched only once. */
  readonly #here = new Map<CueName, Take[]>();
  readonly #last = new Map<CueName, Take>();
  /** What has yet to be decoded, or null before the pack has come. */
  #raw: Raw[] | null = null;
  /** How often something else has come in its place, such as the page on which one signs in to a wifi. */
  #wrong = 0;
  #busy = false;
  #notBefore = 0;
  readonly #url: string;

  constructor(url: string = packed) { this.#url = url; }

  /** Sees to it that they come. It may be called as often as one likes. */
  bring(ear: Ear): void {
    if (this.#busy || this.#raw?.length === 0 || this.#wrong >= TRIES || Date.now() < this.#notBefore) return;
    this.#busy = true;
    void this.#bring(ear).catch(() => undefined).then(() => { this.#busy = false; this.#notBefore = Date.now() + AGAIN; });
  }
  async #bring(ear: Ear): Promise<void> {
    if (this.#raw === null) {
      // The browser may have kept what was wrong.
      const enough = new AbortController(), clock = setTimeout(() => { enough.abort(); }, TOO_LATE);
      const pack = await fetch(this.#url, { priority: 'low', signal: enough.signal, ...(this.#wrong > 0 ? { cache: 'reload' } : {}) }).then((answer) => (answer.ok ? answer.arrayBuffer() : null)).finally(() => { clearTimeout(clock); });
      if (pack === null) return;
      try { this.#raw = unpack(pack); } catch { this.#wrong += 1; return; }
    }
    const due = this.#raw, again: Raw[] = [], asleep = (): boolean => !ear.awake;
    const work = async (): Promise<void> => {
      while (due.length > 0) {
        // Nothing is taken up before it can be decoded.
        if (asleep()) { await ear.whenAwake(); continue; }
        const next = due.shift(), { sleeps } = ear;
        if (next === undefined || await this.#decode(next, ear)) continue;
        // It is not its fault that the sound went to sleep.
        if (ear.sleeps !== sleeps || asleep()) due.unshift(next); else if ((next.tries += 1) < TRIES) again.push(next);
      }
    };
    await Promise.all(Array.from({ length: AT_ONCE }, work));
    this.#raw = again;
  }
  async #decode({ name, file }: Raw, ear: Ear): Promise<boolean> {
    let clock: ReturnType<typeof setTimeout> | undefined;
    try {
      const sound = await Promise.race([ear.decode(file), new Promise<null>((over) => { clock = setTimeout(over, LOST, null); })]), take = sound === null ? null : takeOf(sound);
      if (take === null) return false;
      this.#here.set(name, [...this.#here.get(name) ?? [], take]);
      return true;
    } catch { return false; } finally { clearTimeout(clock); }
  }

  /** One of its takes, and not the one that was played last. Null as long as there is none, but then it is the next to be decoded. */
  pick(name: CueName): Take | null {
    if (!this.#here.has(name)) this.#raw?.sort((a, b) => Number(b.name === name) - Number(a.name === name));
    const all = this.#here.get(name) ?? [], last = this.#last.get(name), others = all.length > 1 ? all.filter((take) => take !== last) : all;
    return others[Math.floor(Math.random() * others.length)] ?? null;
  }
  /** Tells that this one is played. What was picked may still be refused. */
  played(name: CueName, take: Take): void { this.#last.set(name, take); }
}

const laterOf = (name: CueName): number => (name.startsWith('own') ? AFTER_THE_LINE : 0);
/** Seconds from the cue until its last sound. */
export const takeSeconds = (take: Take, cue: Cue): number => STEADY[cue.name]?.seconds ?? laterOf(cue.name) + take.long / bendOf(cue);

/** Rises and falls so that one that begins as another goes keeps the noise as loud as it was. */
function breath(seconds: number, fade: number, strength: number): Float32Array<ArrayBuffer> {
  const points = 64;
  return Float32Array.from({ length: points }, (_, n) => { const at = (n / (points - 1)) * seconds; return strength * Math.sin((Math.PI / 2) * Math.min(1, at / fade, (seconds - at) / fade)); });
}

export function playTake(context: BaseAudioContext, output: AudioNode, take: Take, cue: Cue, when: number): void {
  const source = context.createBufferSource(), gain = context.createGain(), { strength = 1 } = cue, steady = STEADY[cue.name];
  source.buffer = take.sound;
  source.playbackRate.value = bendOf(cue);
  source.connect(gain).connect(output);
  if (steady === undefined) {
    gain.gain.value = strength;
    source.start(when + laterOf(cue.name), take.from, take.long);
    return;
  }
  gain.gain.setValueCurveAtTime(breath(steady.seconds, steady.fade, strength), when, steady.seconds);
  source.loop = true;
  source.loopStart = ROUND_FROM;
  source.loopEnd = ROUND_FROM + steady.round;
  // Each begins somewhere else, so that the same bit of noise does not come back every second.
  source.start(when, ROUND_FROM + Math.random() * steady.round);
  source.stop(when + steady.seconds);
}
