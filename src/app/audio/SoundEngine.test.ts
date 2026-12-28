import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { SoundEngine } from './SoundEngine';

const made: Context[] = [];
class Gain { to: unknown = null; gain = { cancelScheduledValues: vi.fn(), setTargetAtTime: vi.fn() }; connect = <T>(to: T): T => { this.to = to; return to; }; }
class Source { buffer: unknown = null; onended: (() => void) | null = null; connect = <T>(to: T): T => to; start = vi.fn(); stop = vi.fn(); }
class Context {
  state = 'running';
  currentTime = 0;
  readonly destination = {};
  readonly gains: Gain[] = [];
  readonly sources: Source[] = [];
  createGain = (): Gain => { const gain = new Gain(); this.gains.push(gain); return gain; };
  createBufferSource = (): Source => { const source = new Source(); this.sources.push(source); return source; };
  decodeAudioData = (file: ArrayBuffer): Promise<ArrayBuffer> => (file.byteLength === 0 ? Promise.reject(new Error('no sound')) : Promise.resolve(file));
  onstatechange: (() => void) | null = null;
  constructor() { made.push(this); }
  become(state: string): Promise<void> { this.state = state; this.onstatechange?.(); return Promise.resolve(); }
  resume = (): Promise<void> => this.become('running');
  suspend = (): Promise<void> => this.become('suspended');
  close = (): Promise<void> => this.become('closed');
}
vi.mock('./synth', () => ({ createOutput: () => ({}), cueSeconds: () => 1, playCue: () => undefined }));
beforeEach(() => { made.length = 0; vi.stubGlobal('AudioContext', Context); vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

it('wakes up after a short time in the background', () => {
  const sound = new SoundEngine(() => undefined);
  sound.unlock();
  sound.suspend();
  vi.advanceTimersByTime(5000);
  sound.resume();
  expect(made.map(({ state }) => state)).toEqual(['running']);
});
it('starts afresh with the first touch after an hour in the background', () => {
  const sound = new SoundEngine(() => undefined);
  sound.unlock();
  sound.suspend();
  vi.advanceTimersByTime(3_600_000);
  sound.resume();
  expect(made.map(({ state }) => state)).toEqual(['closed']);
  sound.unlock();
  expect(made.map(({ state }) => state)).toEqual(['closed', 'running']);
});
it('tells when a call takes the sound, and has it back with the next touch', () => {
  const interrupted = vi.fn(), sound = new SoundEngine(interrupted);
  sound.unlock();
  sound.suspend();
  sound.resume();
  expect(interrupted).not.toHaveBeenCalled();
  void made[0]?.become('interrupted');
  expect(interrupted).toHaveBeenCalledOnce();
  sound.unlock();
  expect(made.map(({ state }) => state)).toEqual(['running']);
});
it('counts from when it fell asleep, whatever else happens in the pocket', () => {
  const sound = new SoundEngine(() => undefined);
  sound.unlock();
  sound.suspend();
  vi.advanceTimersByTime(3_600_000);
  sound.suspend();
  sound.resume();
  expect(made.map(({ state }) => state)).toEqual(['closed']);
});

/** What the noises are on their way to, one after another. */
const noises = (): unknown[] => made[0]?.gains[0]?.gain.setTargetAtTime.mock.calls.map(([to]: unknown[]) => to) ?? [];
it('has every noise step back while somebody speaks, and come back when it is over', async () => {
  const sound = new SoundEngine(() => undefined), over = vi.fn();
  sound.unlock();
  const voice = await sound.decode(new ArrayBuffer(8));
  if (voice === null) throw new Error('It should be a sound');
  void sound.speak(voice).then(over);
  expect(noises()).toEqual([0.22]);
  await Promise.resolve();
  expect(over).not.toHaveBeenCalled();
  made[0]?.sources[0]?.onended?.();
  await Promise.resolve();
  expect(noises()).toEqual([0.22, 1]);
  expect(over).toHaveBeenCalledOnce();
});
it.each(['hush', 'speak', 'close'] as const)('is over at once for whoever is cut off by %s', async (how) => {
  const sound = new SoundEngine(() => undefined), over = vi.fn(), voice = {} as AudioBuffer;
  sound.unlock();
  void sound.speak(voice).then(over);
  if (how === 'speak') void sound.speak(voice); else sound[how]();
  await Promise.resolve();
  expect(over).toHaveBeenCalledOnce();
  if (how !== 'close') expect(made[0]?.sources[0]?.stop).toHaveBeenCalledOnce();
});
it('takes a line that comes while the sound is waking up, but none while the game is away', async () => {
  const sound = new SoundEngine(() => undefined);
  sound.unlock();
  const [context] = made, late = vi.fn();
  if (context === undefined) throw new Error('There is no sound');
  let wake = (): void => undefined;
  context.state = 'suspended';
  context.resume = () => new Promise((awake) => { wake = () => { void context.become('running'); awake(); }; });
  sound.unlock();
  void sound.decode(new ArrayBuffer(8)).then(late);
  await vi.advanceTimersByTimeAsync(800);
  expect(late).not.toHaveBeenCalled();
  wake();
  await vi.advanceTimersByTimeAsync(0);
  expect(late).toHaveBeenCalledExactlyOnceWith(expect.any(ArrayBuffer));
  sound.suspend();
  late.mockClear();
  void sound.decode(new ArrayBuffer(8)).then(late);
  await vi.advanceTimersByTimeAsync(5000);
  expect(late).not.toHaveBeenCalled();
});
it('says nothing before the first touch, and nothing that is no sound', async () => {
  const sound = new SoundEngine(() => undefined);
  const early = vi.fn();
  void sound.decode(new ArrayBuffer(8)).then(early);
  await vi.advanceTimersByTimeAsync(5000);
  expect(early).not.toHaveBeenCalled();
  sound.unlock();
  expect(await sound.decode(new ArrayBuffer(0))).toBeNull();
  expect(made[0]?.sources).toEqual([]);
});
it('plays music through what steps back for a voice, and lets it die away when it is stopped', () => {
  const sound = new SoundEngine(() => undefined), over = vi.fn();
  sound.unlock();
  void sound.playMusic({ duration: 60 } as AudioBuffer).then(over);
  const [context] = made, [tune] = context?.sources ?? [];
  expect(tune?.start).toHaveBeenCalledExactlyOnceWith(0, 0);
  expect(context?.gains[1]?.to).toBe(context?.gains[0]);
  sound.stopMusic(4);
  expect(context?.gains[1]?.gain.setTargetAtTime).toHaveBeenCalledExactlyOnceWith(0, 0, 1);
  expect(tune?.stop).toHaveBeenCalledExactlyOnceWith(4);
});
it('goes on with the music where it was after a long time away, and forgets it when it was stopped', async () => {
  const sound = new SoundEngine(() => undefined), over = vi.fn();
  sound.unlock();
  void sound.playMusic({ duration: 60 } as AudioBuffer).then(over);
  if (made[0] !== undefined) made[0].currentTime = 20;
  sound.suspend();
  vi.advanceTimersByTime(3_600_000);
  sound.resume();
  sound.unlock();
  expect(made[1]?.sources[0]?.start).toHaveBeenCalledExactlyOnceWith(0, 20);
  sound.close();
  await vi.advanceTimersByTimeAsync(0);
  expect(over).not.toHaveBeenCalled();
  sound.stopMusic();
  await vi.advanceTimersByTimeAsync(0);
  expect(over).toHaveBeenCalledOnce();
  sound.unlock();
  expect(made[2]?.sources).toEqual([]);
});
it('tells when the music has come to its end', async () => {
  const sound = new SoundEngine(() => undefined), over = vi.fn();
  sound.unlock();
  void sound.playMusic({ duration: 60 } as AudioBuffer).then(over);
  await vi.advanceTimersByTimeAsync(0);
  expect(over).not.toHaveBeenCalled();
  made[0]?.sources[0]?.onended?.();
  await vi.advanceTimersByTimeAsync(0);
  expect(over).toHaveBeenCalledOnce();
});
it('lets what dies away be cut short, but not be drawn out', () => {
  const sound = new SoundEngine(() => undefined);
  sound.unlock();
  void sound.playMusic({ duration: 60 } as AudioBuffer);
  sound.stopMusic(3);
  const tune = made[0]?.sources[0];
  sound.stopMusic(8);
  expect(tune?.stop.mock.calls).toEqual([[3]]);
  if (made[0] !== undefined) made[0].currentTime = 1;
  sound.stopMusic(0.5);
  expect(tune?.stop.mock.calls).toEqual([[3], [1.5]]);
  // Its loudness goes with it, or it would end in a click.
  expect(made[0]?.gains[1]?.gain.setTargetAtTime.mock.calls).toEqual([[0, 0, 0.75], [0, 1, 0.125]]);
  tune?.onended?.();
  sound.stopMusic(0);
  expect(tune?.stop).toHaveBeenCalledTimes(2);
});
