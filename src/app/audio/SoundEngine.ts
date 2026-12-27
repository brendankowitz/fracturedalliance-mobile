/**
 * The one audio context of a fight, and the rules for when it may make a noise.
 *
 * Nothing here ever throws. Sound is decoration: a browser without Web Audio, or one that refuses
 * a context, plays the same game quietly.
 */
import type { Cue } from './cues';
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

export class SoundEngine {
  #context: AudioContext | null = null;
  #output: AudioNode | null = null;
  /** Every noise goes through here, and no voice does. */
  #noises: GainNode | null = null;
  #voice: { readonly source: AudioBufferSourceNode; readonly gain: GainNode; readonly over: () => void } | null = null;
  readonly #limiter = new VoiceLimiter();
  readonly #interrupted: () => void;
  /** Since when, or null while awake. */
  #asleep: number | null = null;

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
        context.onstatechange = () => { if ((context.state as string) === 'interrupted') this.#interrupted(); };
        this.#noises = context.createGain();
        this.#noises.connect(context.destination);
        this.#output = createOutput(context, this.#noises);
      }
      if (this.#context.state !== 'running') ignore(this.#context.resume());
    } catch {
      this.close();
    }
  }

  play(cues: readonly Cue[]): void {
    const context = this.#context;
    const output = this.#output;
    // A context that is not running holds its clock still, so anything queued on it now would
    // all arrive at once when it woke.
    if (context === null || output === null || context.state !== 'running') return;

    try {
      // Alerts first, so that the ordinary noise of a busy frame cannot take their place.
      for (const cue of [...cues].sort((a, b) => Number(isAlert(b.name)) - Number(isAlert(a.name)))) {
        if (this.#limiter.admit(cue.name, context.currentTime, cueSeconds(cue.name))) {
          playCue(context, output, cue, context.currentTime);
        }
      }
    } catch {
      this.close();
    }
  }

  /** Null for a file that is no sound, and while nothing can be heard anyway. After the tap that woke the sound it takes until that is awake. */
  async decode(file: ArrayBuffer): Promise<AudioBuffer | null> {
    const context = this.#context;
    if (context === null || this.#asleep !== null) return null;
    try {
      if (context.state !== 'running') await context.resume();
      // Decoding empties what it is given, and the same line may be said again.
      return await context.decodeAudioData(file.slice(0));
    } catch { return null; }
  }
  /** Somebody speaks, and every noise steps back. It is over at the end of it, or as soon as it is cut off. */
  speak(sound: AudioBuffer): Promise<void> {
    this.hush();
    const context = this.#context, noises = this.#noises;
    if (context?.state !== 'running' || noises === null) return Promise.resolve();
    return new Promise((over) => {
      try {
        const source = context.createBufferSource(), gain = context.createGain();
        source.buffer = sound;
        source.connect(gain).connect(context.destination);
        source.onended = () => { if (this.#voice?.source === source) this.#hushed(); };
        this.#voice = { source, gain, over };
        noises.gain.cancelScheduledValues(context.currentTime);
        noises.gain.setTargetAtTime(BEHIND, context.currentTime, STEPS_BACK);
        source.start();
      } catch {
        this.close();
        over();
      }
    });
  }
  /** Whoever speaks falls silent at once. */
  hush(): void {
    const context = this.#context, voice = this.#voice;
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

  suspend(): void {
    // Told twice, as when the headphones come out in a pocket, it has slept since the first time.
    this.#asleep ??= Date.now();
    if (this.#context !== null && this.#context.state === 'running') ignore(this.#context.suspend());
  }

  /** For coming back from the background. Harmless before the first tap: there is nothing to wake. */
  resume(): void {
    // The next touch makes a new one.
    if (this.#asleep !== null && Date.now() - this.#asleep > STALE_MS) this.close();
    this.#asleep = null;
    if (this.#context !== null && this.#context.state !== 'running') ignore(this.#context.resume());
  }

  /** Cuts off everything, tails included. The next `unlock` starts afresh. */
  close(): void {
    const context = this.#context, voice = this.#voice;
    this.#context = null;
    this.#output = null;
    this.#noises = null;
    this.#voice = null;
    voice?.over();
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
