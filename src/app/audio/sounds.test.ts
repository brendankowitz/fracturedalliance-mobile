import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Cue } from './cues';
import { SoundEngine } from './SoundEngine';
import { playTake, Sounds, takeSeconds, type Take } from './sounds';
import { playCue } from './synth';

const RATE = 1000;
/** So many seconds of silence, and of sound after it. */
const sounding = (silent: number, long: number): AudioBuffer => { const samples = new Float32Array((silent + long + 0.05) * RATE).fill(0.5, silent * RATE, (silent + long) * RATE); return { sampleRate: RATE, getChannelData: () => samples } as unknown as AudioBuffer; };
class Param { value = 1; setValueCurveAtTime = vi.fn<(curve: Float32Array, when: number, seconds: number) => void>(); cancelScheduledValues = vi.fn(); setTargetAtTime = vi.fn(); }
class Gain { gain = new Param(); connect = <T>(to: T): T => to; }
class Source { buffer: unknown = null; playbackRate = new Param(); loop = false; loopStart = 0; loopEnd = 0; connect = <T>(to: T): T => to; start = vi.fn(); stop = vi.fn(); }
const made: Context[] = [];
class Context {
  state = 'running'; currentTime = 0; destination = {}; onstatechange: (() => void) | null = null;
  readonly sources: Source[] = []; readonly gains: Gain[] = [];
  constructor() { made.push(this); }
  createGain = (): Gain => { const gain = new Gain(); this.gains.push(gain); return gain; };
  createBufferSource = (): Source => { const source = new Source(); this.sources.push(source); return source; };
  decodeAudioData = (): Promise<AudioBuffer> => Promise.resolve(sounding(0.03, 0.2));
  close = (): Promise<void> => { this.state = 'closed'; return Promise.resolve(); };
}
vi.mock('./synth', async (real) => ({ ...await real<typeof import('./synth')>(), createOutput: () => ({}), playCue: vi.fn() }));

/** A pack of these takes. Each says who it is by its length. */
function packed(takes: Readonly<Record<string, readonly number[]>>, magic = 'AAFX'): ArrayBuffer {
  let at = 0;
  const index = Object.fromEntries(Object.entries(takes).map(([name, all]) => [name, all.map((bytes) => { at += bytes; return [at - bytes, bytes]; })]));
  const head = new TextEncoder().encode(JSON.stringify(index)), pack = new Uint8Array(8 + head.length + at);
  pack.set(new TextEncoder().encode(magic));
  new DataView(pack.buffer).setUint32(4, head.length, true);
  pack.set(head, 8);
  return pack.buffer;
}
let asked = 0, net: () => Promise<Response>;
const serve = (pack: ArrayBuffer) => (): Promise<Response> => Promise.resolve(new Response(pack));
beforeEach(() => {
  vi.useFakeTimers();
  made.length = 0; asked = 0; net = serve(packed({ tap: [1, 2], gun: [3, 4, 5] }));
  vi.mocked(playCue).mockClear();
  vi.stubGlobal('AudioContext', Context);
  vi.stubGlobal('fetch', vi.fn(() => { asked += 1; return net(); }));
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
const settle = async (): Promise<void> => { await vi.advanceTimersByTimeAsync(0); };
const decode = (): Promise<AudioBuffer> => Promise.resolve(sounding(0.03, 0.2));

it('decodes what is likely to be heard first, three at a time, and what is wanted before that', async () => {
  const waiting: (() => void)[] = [], begun: number[] = [], sounds = new Sounds('effects.pack');
  net = serve(packed({ won: [1], dig: [2], boom: [3, 4], thud: [5], tap: [6, 7] }));
  const slow = (file: ArrayBuffer): Promise<AudioBuffer> => { begun.push(file.byteLength); return new Promise((come) => { waiting.push(() => { come(sounding(0, 0.2)); }); }); };
  sounds.bring(slow);
  sounds.bring(slow);
  await settle();
  expect(begun).toEqual([6, 7, 2]);
  expect(sounds.pick('thud')).toBeNull();
  waiting.shift()?.();
  await settle();
  expect(begun.slice(3)).toEqual([5]);
  expect([sounds.pick('tap') === null, sounds.pick('dig')]).toEqual([false, null]);
  expect(asked).toBe(1);
});
it('leaves out the silence of the encoder, and never plays the same take twice in a row', async () => {
  const sounds = new Sounds('effects.pack');
  sounds.bring(decode);
  await settle();
  const picked = Array.from({ length: 40 }, () => sounds.pick('gun'));
  expect(new Set(picked).size).toBe(3);
  expect(picked.every((take, n) => take !== null && take !== picked[n - 1])).toBe(true);
  expect(picked[0]?.from).toBeCloseTo(0.03);
  expect(picked[0]?.long).toBeCloseTo(0.2);
});
it.each<[string, () => Promise<Response>]>([['no net', () => Promise.reject(new Error('no net'))], ['no such file', () => Promise.resolve(new Response(null, { status: 404 }))]])('asks again after a while when there is %s', async (_, none) => {
  const good = net, sounds = new Sounds('effects.pack');
  net = none;
  sounds.bring(decode);
  await settle();
  net = good;
  sounds.bring(decode);
  await settle();
  expect([asked, sounds.pick('tap')]).toEqual([1, null]);
  await vi.advanceTimersByTimeAsync(30_000);
  sounds.bring(decode);
  await settle();
  expect(asked).toBe(2);
  expect(sounds.pick('tap')).not.toBeNull();
});
const whole = packed({ tap: [1, 2] }), broken: Readonly<Record<string, ArrayBuffer>> = {
  empty: new ArrayBuffer(0), 'a page that says something else': new TextEncoder().encode('<!DOCTYPE html><html></html>').buffer, 'of another kind': packed({ tap: [1] }, 'NOPE'),
  'cut off in its index': whole.slice(0, 14), 'without a list': (() => { const pack = whole.slice(0); new Uint8Array(pack).fill(0x20, 8, 12); return pack; })(),
};
it.each(Object.keys(broken))('gives up on a pack that is %s', async (how) => {
  const sounds = new Sounds('effects.pack');
  net = serve(broken[how] ?? whole);
  for (let n = 0; n < 3; n += 1) { sounds.bring(decode); await vi.advanceTimersByTimeAsync(30_000); }
  expect([asked, sounds.pick('tap')]).toEqual([1, null]);
});
it('leaves out what is no sound, after it has tried three times, and has all the others', async () => {
  const sounds = new Sounds('effects.pack'), bad = vi.fn((file: ArrayBuffer) => (file.byteLength === 1 ? Promise.resolve(null) : file.byteLength === 2 ? Promise.reject(new Error('no sound')) : decode()));
  for (let n = 0; n < 6; n += 1) { sounds.bring(bad); await vi.advanceTimersByTimeAsync(30_000); }
  expect([asked, bad.mock.calls.length, sounds.pick('tap')]).toEqual([1, 3 + 2 * 3, null]);
  expect(sounds.pick('gun')).not.toBeNull();
});
it('does not wait for ever for a context that has gone', async () => {
  const sounds = new Sounds('effects.pack');
  net = serve(packed({ tap: [1] }));
  sounds.bring(() => new Promise(() => undefined));
  await vi.advanceTimersByTimeAsync(10_000);
  await vi.advanceTimersByTimeAsync(30_000);
  sounds.bring(decode);
  await settle();
  expect(sounds.pick('tap')).not.toBeNull();
  expect(asked).toBe(1);
});

it('plays the recipe until the pack is there, and needs no other download for a new context', async () => {
  const engine = new SoundEngine(() => undefined);
  engine.unlock();
  engine.play([{ name: 'tap' }]);
  expect(playCue).toHaveBeenCalledOnce();
  await vi.advanceTimersByTimeAsync(100);
  const [first] = made;
  if (first === undefined) throw new Error('There is no sound');
  first.currentTime = 1;
  // What the pack does not hold is still made on the spot.
  engine.play([{ name: 'tap' }, { name: 'won' }]);
  expect([vi.mocked(playCue).mock.calls.length, first.sources.length]).toEqual([2, 1]);
  engine.close();
  engine.unlock();
  engine.play([{ name: 'tap' }]);
  await vi.advanceTimersByTimeAsync(60_000);
  expect([vi.mocked(playCue).mock.calls.length, made[1]?.sources.length, asked]).toEqual([2, 1, 1]);
});
it('is played by its recipe for ever when there is no net, and nothing breaks', async () => {
  const engine = new SoundEngine(() => undefined);
  net = () => Promise.reject(new Error('no net'));
  engine.unlock();
  for (let n = 0; n < 5; n += 1) { const [context] = made; if (context !== undefined) context.currentTime = n; engine.play([{ name: 'gun' }]); await vi.advanceTimersByTimeAsync(20_000); }
  expect(playCue).toHaveBeenCalledTimes(5);
});

const take: Take = { sound: sounding(0.03, 0.4), from: 0.03, long: 0.4 };
function played(cue: Cue): { source: Source; gain: Gain } {
  const context = new Context();
  playTake(context as unknown as BaseAudioContext, {} as AudioNode, take, cue, 5);
  const { sources: [source], gains: [gain] } = context;
  if (source === undefined || gain === undefined) throw new Error('Nothing was played');
  return { source, gain };
}
it('bends and strengthens it as the cue says, and knows how long that lasts', () => {
  const { source, gain } = played({ name: 'boom', pitch: -12, strength: 0.7 });
  expect([source.playbackRate.value, gain.gain.value]).toEqual([0.5, 0.7]);
  expect(source.start).toHaveBeenCalledExactlyOnceWith(5, 0.03, 0.4);
  expect(takeSeconds(take, { name: 'boom', pitch: -12 })).toBeCloseTo(0.8);
  expect(takeSeconds(take, { name: 'boom' })).toBeCloseTo(0.4);
});
it('lets whoever speaks begin once the line has opened', () => {
  expect(played({ name: 'ownOdo' }).source.start).toHaveBeenCalledExactlyOnceWith(5.16, 0.03, 0.4);
  expect(takeSeconds(take, { name: 'ownOdo' })).toBeCloseTo(0.56);
});
// As often as the game repeats them: src/game/ram.ts, src/render/joining/Dock.ts and Meeting.ts.
it.each([['roar', 0.73], ['roar', 1], ['grind', 0.85], ['grind', 1.3]] as const)('%s never stops when it comes every %d seconds, at any pitch', (name, every) => {
  for (const pitch of [-4, 0, 6]) {
    const { source, gain } = played({ name, pitch }), [curve, when, seconds] = gain.gain.setValueCurveAtTime.mock.calls[0] ?? [];
    if (curve === undefined || seconds === undefined) throw new Error('It has no breath');
    expect([when, source.loop, source.stop.mock.calls]).toEqual([5, true, [[5 + seconds]]]);
    const at = (t: number): number => (t < 0 || t > seconds ? 0 : curve[Math.round((t / seconds) * (curve.length - 1))] ?? 0);
    // Two noises that have nothing to do with each other add up by their power.
    const power = Array.from({ length: 100 }, (_, n) => [0, 1, 2, 3].reduce((sum, back) => sum + at((n / 100) * every + back * every) ** 2, 0));
    expect(Math.min(...power)).toBeGreaterThan(0.9);
    expect(Math.max(...power) / Math.min(...power)).toBeLessThan(2.1);
  }
});
