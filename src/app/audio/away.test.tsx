/** The game is put away in the middle of a voice: the voice waits, goes on where it was, and is heard to its end. */
import { act, render } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { newGame } from '@game/newGame';
import { GlassCall } from '../components/glass/GlassCall';
import { Says } from '../components/Says';
import { Session } from '../Session';
import { Reading } from '../story/tale/hall';
import { loadTale, taleWords } from '../story/told';
import { SoundEngine } from './SoundEngine';
import { speech } from './speech';

/** Everybody has been recorded. */
vi.mock('../story/told', async (real) => ({ ...await real<typeof import('../story/told')>(), voiceUrl: (id: string) => `${id}.mp3` }));
vi.mock('@render/pictures', () => ({ urlOf: (name: string) => name }));
vi.mock('./synth', () => ({ createOutput: () => ({}), cueSeconds: () => 1, playCue: () => undefined }));
beforeAll(loadTale);

/** Seconds that every voice lasts. */
const LONG = 7;
/** Every piece of a voice that could be heard: which voice it was, and from which second to which. */
let heard: { from: number; to: number }[] = [];
/** The phone holds the sound, and says nothing of it. */
let stuck = false;
let context: Context | null = null;
class Node { gain = { cancelScheduledValues: () => undefined, setTargetAtTime: () => undefined }; connect = <T,>(to: T): T => to; }
class Source extends Node {
  buffer = null; onended: (() => void) | null = null; at: number | null = null; piece = { from: 0, to: 0 };
  start(...[, from = 0]: number[]): void { this.at = from; this.piece = { from, to: from }; heard.push(this.piece); }
  stop(): void { this.at = null; }
  goOn(by: number): void {
    if (this.at === null) return;
    this.piece.to = this.at = Math.min(LONG, this.at + by);
    if (this.at >= LONG) { this.at = null; this.onended?.(); }
  }
}
/** Its clock runs only while it does. */
class Context {
  state = 'suspended'; currentTime = 0; destination = {}; sources: Source[] = []; onstatechange: (() => void) | null = null;
  // eslint-disable-next-line @typescript-eslint/no-this-alias -- the only way to the one that the engine has made
  constructor() { context = this; }
  createGain = (): Node => new Node();
  createBufferSource = (): Source => { const source = new Source(); this.sources.push(source); return source; };
  decodeAudioData = (): Promise<AudioBuffer> => Promise.resolve({ duration: LONG } as AudioBuffer);
  become(state: string): Promise<void> { return new Promise((done) => { setTimeout(() => { if (this.state === 'closed') return; this.state = state; this.onstatechange?.(); done(); }, 50); }); }
  resume = (): Promise<void> => this.become('running');
  suspend = (): Promise<void> => this.become('suspended');
  close = (): Promise<void> => { this.state = 'closed'; return Promise.resolve(); };
  goOn(by: number): void { if (this.state !== 'running' || stuck) return; this.currentTime += by; for (const source of this.sources) source.goOn(by); }
}
let sound: SoundEngine, frame: (seconds: number) => void, seen = true;
/** What the game does with the sound when it is put away, and when it comes back. */
function look(now: boolean): void {
  seen = now;
  document.dispatchEvent(new Event('visibilitychange'));
  if (now) sound.resume(); else sound.suspend();
}
const STEP = 0.05;
async function pass(seconds: number): Promise<void> {
  for (let n = 0; n < seconds / STEP; n += 1) await act(async () => { await vi.advanceTimersByTimeAsync(STEP * 1000); context?.goOn(STEP); if (seen) frame(STEP); });
}
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('AudioContext', Context);
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(new ArrayBuffer(8)))));
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => (seen ? 'visible' : 'hidden'));
  heard = []; stuck = false; seen = true; frame = () => undefined;
  sound = new SoundEngine(() => undefined);
  Object.assign(speech, { on: true, mouth: sound });
  sound.unlock();
});
afterEach(() => { speech.leave(); vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

/** Each of them says two lines, one after another. */
const PLACES: Readonly<Record<string, () => void>> = {
  'a call': () => { render(<GlassCall session={new Session(newGame('1', 3), [], false)} call={{ id: 'one', who: 'odo', lines: ['One', 'Two'], voiced: ['one', 'two'], replies: [{ text: 'Yes', then: [] }] }} answer={vi.fn()} cue={vi.fn()} calm />); },
  'a scene': () => { render(<Says talk={{ who: 'odo', lines: ['One', 'Two'], voiced: ['one', 'two'] }} at={newGame('1', 3)} answer={vi.fn()} />); },
  'the tape': () => {
    const { RECORDINGS } = taleWords(), reading = new Reading([{ recording: 5 }], { ...RECORDINGS[5], heard: [{ id: 'one', voice: 'loudspeaker', text: 'One' }, { id: 'two', voice: 'loudspeaker', text: 'Two' }] }, { cue: () => undefined, changed: () => undefined, done: () => undefined });
    frame = (seconds) => { reading.update(seconds); };
  },
};
const whole = [{ from: 0, to: LONG }, { from: 0, to: LONG }];
const about = (pieces: typeof heard): typeof heard => pieces.map(({ from, to }) => ({ from: Math.round(from * 10) / 10, to: Math.round(to * 10) / 10 }));

describe.each(Object.keys(PLACES))('in %s', (place) => {
  /** Begins, and goes on until the first voice has said about four seconds of its seven. */
  async function begun(): Promise<void> { PLACES[place]?.(); for (let n = 0; n < 200 && (heard[0]?.to ?? 0) < 4; n += 1) await pass(STEP); expect(heard).toHaveLength(1); }

  it.each([3, 12, 60])('a voice goes on where it was after %i seconds away, and so does the next one', async (away) => {
    await begun();
    look(false);
    await pass(away);
    expect(heard).toHaveLength(1);
    expect(heard[0]?.to).toBeLessThan(4.3);
    look(true);
    await pass(14);
    expect(about(heard)).toEqual(whole);
    expect(speech.goesOn).toBe(false);
  });
  it('after so long that only a tap wakes the sound, that tap has the line on the screen go on', async () => {
    await begun();
    look(false);
    await pass(300);
    look(true);
    await pass(2);
    const { to = 0 } = heard[0] ?? {};
    expect(heard).toHaveLength(1);
    sound.unlock();
    await pass(14);
    expect(heard).toHaveLength(3);
    expect(about(heard)).toEqual([{ from: 0, to: Math.round(to * 10) / 10 }, { from: Math.round(to * 10) / 10, to: LONG }, whole[1]]);
  });
  it('a voice that the phone has taken away ends by itself while we look on', async () => {
    await begun();
    stuck = true;
    await pass(9);
    // Nobody waits for it any more, and the next one has begun.
    expect(heard).toHaveLength(2);
  });
});
it('a tap brings the line back although nobody waits for it any more', async () => {
  PLACES['a scene']?.();
  await pass(4);
  sound.suspend();
  await pass(20);
  expect([heard.length, speech.goesOn]).toEqual([1, false]);
  sound.unlock();
  await pass(12);
  expect(about(heard)).toEqual(whole);
});
it('nobody speaks while the game is away, also when it was put away again before the sound was awake', async () => {
  PLACES['a scene']?.();
  await pass(3);
  look(false);
  await pass(3);
  const { to = 0 } = heard[0] ?? {};
  look(true);
  look(false);
  await pass(10);
  expect(heard).toHaveLength(1);
  // It takes a moment to fall asleep again.
  expect((heard[0]?.to ?? 0) - to).toBeLessThan(0.2);
  look(true);
  await pass(16);
  expect(about(heard)).toEqual(whole);
});
it('a quick look away does not leave the sound asleep', async () => {
  PLACES['a scene']?.();
  await pass(1);
  look(false);
  look(true);
  await pass(16);
  expect(about(heard)).toEqual(whole);
});
