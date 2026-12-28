/**
 * The one audio context of a fight, and the rules for when it may make a noise.
 *
 * Nothing here ever throws. Sound is decoration: a browser without Web Audio, or one that refuses
 * a context, plays the same game quietly.
 */
import type { Cue } from './cues';
import { playTake, Sounds, takeSeconds } from './sounds';
import { createOutput, cueSeconds, playCue } from './synth';
import { isAlert, VoiceLimiter } from './VoiceLimiter';

type ContextConstructor = new () => AudioContext;

function contextConstructor(): ContextConstructor | null {
  const scope = globalThis as {
    AudioContext?: ContextConstructor;
    // Safari before 14.1, which iOS web views were for a long while.
    webkitAudioContext?: ContextConstructor;
  };
  return scope.AudioContext ?? scope.webkitAudioContext ?? null;
}

/** These promises reject when the browser is not ready to oblige, and the next tap asks again. */
function ignore(promise: Promise<void>): void {
  promise.catch(() => undefined);
}

/** After this long in the background an iPhone's context may say that it runs, and never be heard again. */
const STALE_MS = 60_000;

/** How loud everything else is while somebody speaks, and the seconds in which it goes, and waits before it comes back. */
const BEHIND = 0.22, STEPS_BACK = 0.06, WAITS = 0.4, COMES_BACK = 0.3;
/** Seconds in which a voice that is cut off fades, so that it does not click. */
const CUT = 0.04;

/** Seconds in which music that has to stop dies away, when nothing is said about it. */
const DIES_AWAY = 2;

/** What is said or played, from which second on, and who is told at its end. */
interface Kept { readonly sound: AudioBuffer; readonly from: number; readonly over: () => void }

export class SoundEngine {
  #context: AudioContext | null = null;
  #output: AudioNode | null = null;
  /** Every noise and the music go through here, and no voice does. */
  #noises: GainNode | null = null;
  /** Whoever speaks. `began` is when the first word was, or would have been, by the clock of the context. */
  #voice: { readonly source: AudioBufferSourceNode; readonly gain: GainNode; readonly sound: AudioBuffer; readonly began: number; readonly over: () => void } | null = null;
  /** Whoever was cut off with a context that was closed after a long sleep, and goes on from there in the next one. */
  #kept: Kept | null = null;
  /** The music. Like the noises it steps back while somebody speaks. */
  #tune: { readonly source: AudioBufferSourceNode; readonly gain: GainNode; readonly sound: AudioBuffer; readonly began: number; readonly over: () => void } | null = null;
  /** Music that dies away, and when each is gone, by the clock of the context. */
  readonly #fading = new Map<AudioBufferSourceNode, { readonly gain: GainNode; readonly gone: number }>();
  /** Music whose context was closed, and which goes on from there in the next one. */
  #keptTune: Kept | null = null;
  readonly #waiting = new Set<() => void>();
  readonly #limiter = new VoiceLimiter();
  /** Kept when the context is not. */
  readonly #sounds = new Sounds();
  readonly #interrupted: () => void;
  /** Since when, or null while awake. */
  #asleep: number | null = null;
  /** Counts up whenever it falls asleep, or its context is closed. */
  #sleeps = 0;

  /** `interrupted` is told when the phone takes the sound for a call, which can happen without hiding the game. */
  constructor(interrupted: () => void) { this.#interrupted = interrupted; }

  /**
   * Makes or wakes the context. Only ever call this from inside a tap or a key press: browsers,
   * and iOS above all, will not let a context make a sound that was started any other way.
   */
  unlock(): void {
    this.#asleep = null;
    try {
      if (this.#context === null) {
        const Context = contextConstructor();
        if (Context === null) return;
        // Heard beside somebody's own music, and silenced by the switch on the side of an iPhone.
        const { audioSession } = navigator as { audioSession?: { type: string } };
        if (audioSession !== undefined) audioSession.type = 'ambient';
        const context = this.#context = new Context();
        // Only Safari has this state, and the types do not know it.
        context.onstatechange = () => {
          if ((context.state as string) === 'interrupted') this.#interrupted();
          // Whoever was away only for a moment may be back before it has fallen asleep.
          if (context.state === 'suspended' && this.#asleep === null && context === this.#context) ignore(context.resume());
          // And whoever has gone again while it was still waking up must not leave it awake.
          if (context.state === 'running' && this.#asleep !== null && context === this.#context) ignore(context.suspend());
          this.#wake();
        };
        this.#noises = context.createGain();
        this.#noises.connect(context.destination);
        this.#output = createOutput(context, this.#noises);
        const kept = this.#kept;
        this.#kept = null;
        if (kept !== null) this.#begin(context, this.#noises, kept);
        const tune = this.#keptTune;
        this.#keptTune = null;
        if (tune !== null) this.#strikeUp(context, this.#noises, tune);
      }
      if (this.#context.state !== 'running') ignore(this.#context.resume());
      this.#wake();
    } catch {
      this.close();
    }
  }

  /** Fetches the noises, once there is a context. For whoever has them on: the sound may be awake only for the voices or the music. */
  bringNoises(): void { if (this.#context !== null) this.#sounds.bring(this); }

  play(cues: readonly Cue[]): void {
    const context = this.#context;
    const output = this.#output;
    this.bringNoises();
    // A context that is not running holds its clock still, so anything queued on it now would
    // all arrive at once when it woke.
    if (context === null || output === null || context.state !== 'running') return;

    try {
      // Alerts first, so that the ordinary noise of a busy frame cannot take their place.
      for (const cue of [...cues].sort((a, b) => Number(isAlert(b.name)) - Number(isAlert(a.name)))) {
        const take = this.#sounds.pick(cue.name), now = context.currentTime;
        if (!this.#limiter.admit(cue.name, now, take === null ? cueSeconds(cue.name) : takeSeconds(take, cue))) continue;
        if (take === null) { playCue(context, output, cue, now); continue; }
        this.#sounds.played(cue.name, take);
        playTake(context, output, take, cue, now);
      }
    } catch {
      this.close();
    }
  }

  get sleeps(): number { return this.#sleeps; }
  get awake(): boolean { return this.#context?.state === 'running' && this.#asleep === null; }
  /** After the first tap, or after the next one when the phone has taken the sound away. */
  whenAwake(): Promise<void> { return this.awake ? Promise.resolve() : new Promise((wake) => { this.#waiting.add(wake); }); }
  #wake(): void {
    if (!this.awake) return;
    for (const wake of this.#waiting) wake();
    this.#waiting.clear();
  }

  /** Null for a file that is no sound. It takes until the sound is awake. */
  async decode(file: ArrayBuffer): Promise<AudioBuffer | null> {
    await this.whenAwake();
    // Decoding empties what it is given, and the same line may be said again.
    try { return await this.#context?.decodeAudioData(file.slice(0)) ?? null; } catch { return null; }
  }
  /** Somebody speaks, and every noise steps back. It is over at the end of it, or as soon as it is cut off. Asleep, it stands still, and goes on with the sound. */
  speak(sound: AudioBuffer): Promise<void> {
    this.hush();
    const context = this.#context, noises = this.#noises;
    return new Promise((over) => {
      if (context === null || noises === null) { this.#kept = { sound, from: 0, over }; return; }
      try { this.#begin(context, noises, { sound, from: 0, over }); } catch { this.close(); over(); }
    });
  }
  #begin(context: AudioContext, noises: GainNode, { sound, from, over }: Kept): void {
    const source = context.createBufferSource(), gain = context.createGain();
    source.buffer = sound;
    source.connect(gain).connect(context.destination);
    source.onended = () => { if (this.#voice?.source === source) this.#hushed(); };
    this.#voice = { source, gain, sound, began: context.currentTime - from, over };
    noises.gain.cancelScheduledValues(context.currentTime);
    noises.gain.setTargetAtTime(BEHIND, context.currentTime, STEPS_BACK);
    source.start(0, from);
  }
  /** Seconds that whoever speaks has still to say, by the clock of the sound, which stands still while that sleeps. */
  get left(): number {
    if (this.#kept !== null) return this.#kept.sound.duration - this.#kept.from;
    return this.#voice === null ? 0 : this.#voice.sound.duration - ((this.#context?.currentTime ?? 0) - this.#voice.began);
  }
  /** Whoever speaks falls silent at once. */
  hush(): void {
    const context = this.#context, voice = this.#voice, kept = this.#kept;
    this.#kept = null;
    kept?.over();
    if (context === null || voice === null) return;
    voice.gain.gain.setTargetAtTime(0, context.currentTime, CUT / 4);
    voice.source.stop(context.currentTime + CUT);
    this.#hushed();
  }
  /** The noises come back after a moment, unless somebody else goes on speaking. */
  #hushed(): void {
    const context = this.#context, voice = this.#voice;
    this.#voice = null;
    if (context !== null) this.#noises?.gain.setTargetAtTime(1, context.currentTime + WAITS, COMES_BACK);
    voice?.over();
  }

  /** Plays a piece of music once, in place of any other. It is over at its end, or as soon as it has to stop. */
  playMusic(sound: AudioBuffer): Promise<void> {
    this.stopMusic();
    const context = this.#context, noises = this.#noises;
    return new Promise((over) => {
      if (context === null || noises === null) { this.#keptTune = { sound, from: 0, over }; return; }
      try { this.#strikeUp(context, noises, { sound, from: 0, over }); } catch { this.close(); this.stopMusic(); over(); }
    });
  }
  #strikeUp(context: AudioContext, noises: GainNode, { sound, from, over }: Kept): void {
    const source = context.createBufferSource(), gain = context.createGain();
    source.buffer = sound;
    source.connect(gain).connect(noises);
    source.onended = () => { this.#fading.delete(source); if (this.#tune?.source === source) { this.#tune = null; over(); } };
    this.#tune = { source, gain, sound, began: context.currentTime - from, over };
    source.start(0, from);
  }
  /** The music dies away within so many seconds, and so does what was already dying away more slowly. */
  stopMusic(seconds = DIES_AWAY): void {
    const context = this.#context, tune = this.#tune, kept = this.#keptTune;
    this.#tune = this.#keptTune = null;
    if (context !== null) {
      const gone = context.currentTime + seconds;
      if (tune !== null) this.#fading.set(tune.source, { gain: tune.gain, gone: Infinity });
      for (const [source, fade] of this.#fading) if (fade.gone > gone) {
        fade.gain.gain.setTargetAtTime(0, context.currentTime, seconds / 4);
        source.stop(gone);
        this.#fading.set(source, { ...fade, gone });
      }
    }
    tune?.over();
    kept?.over();
  }

  suspend(): void {
    // Told twice, as when the headphones come out in a pocket, it has slept since the first time.
    this.#asleep ??= Date.now();
    this.#sleeps += 1;
    if (this.#context !== null && this.#context.state === 'running') ignore(this.#context.suspend());
  }

  /** For coming back from the background. Harmless before the first tap: there is nothing to wake. */
  resume(): void {
    // The next touch makes a new one.
    if (this.#asleep !== null && Date.now() - this.#asleep > STALE_MS) {
      const context = this.#context, voice = this.#voice;
      this.#voice = null;
      if (context !== null && voice !== null) this.#kept = { sound: voice.sound, from: Math.min(voice.sound.duration, context.currentTime - voice.began), over: voice.over };
      this.#shut();
    }
    this.#asleep = null;
    if (this.#context !== null && this.#context.state !== 'running') ignore(this.#context.resume());
    this.#wake();
  }

  /** Cuts off everything, tails included. The next `unlock` starts afresh, and only the music goes on from where it was. */
  close(): void {
    const voice = this.#voice, kept = this.#kept;
    this.#voice = this.#kept = null;
    this.#shut();
    voice?.over();
    kept?.over();
  }
  #shut(): void {
    const context = this.#context, tune = this.#tune;
    this.#tune = null;
    if (context !== null && tune !== null) this.#keptTune = { sound: tune.sound, from: Math.min(tune.sound.duration, context.currentTime - tune.began), over: tune.over };
    this.#sleeps += 1;
    this.#fading.clear();
    this.#context = null;
    this.#output = null;
    this.#noises = null;
    this.#limiter.reset();
    if (context !== null && context.state !== 'closed') {
      try {
        ignore(context.close());
      } catch {
        // Nothing to do with a context that will not even close.
      }
    }
  }
}
