import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { speech as ours, Speech } from './speech';

/** A tenth of a second of nothing, as a file: 8000 samples a second, of eight bits each. */
function silence(): ArrayBuffer {
  const samples = 800, file = new ArrayBuffer(44 + samples), view = new DataView(file), text = (at: number, word: string): void => { for (let n = 0; n < word.length; n += 1) view.setUint8(at + n, word.charCodeAt(n)); };
  text(0, 'RIFF'); view.setUint32(4, 36 + samples, true); text(8, 'WAVEfmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, 8000, true); view.setUint32(28, 8000, true); view.setUint16(32, 1, true); view.setUint16(34, 8, true); text(36, 'data'); view.setUint32(40, samples, true);
  new Uint8Array(file, 44).fill(128);
  return file;
}
/** A mouth that says whatever it is given until it is told that it is over. */
function mouth() {
  let end: (() => void) | null = null;
  const over = (): void => { const now = end; end = null; now?.(); };
  // What it has still to say stands still, as if the phone had taken the sound away.
  return { over, awake: true, whenAwake: () => Promise.resolve(), left: 60, decode: vi.fn((file: ArrayBuffer) => Promise.resolve(file.byteLength > 44 ? { duration: 60 } as AudioBuffer : null)), speak: vi.fn(() => new Promise<void>((done) => { end = done; })), hush: vi.fn(over) };
}
const asked: string[] = [];
let answer: (url: string) => Promise<Response>;
const settle = async (): Promise<void> => { await vi.advanceTimersByTimeAsync(0); };
/** Everybody but `nobody` has been recorded. */
function begin(): { speech: Speech; to: ReturnType<typeof mouth> } {
  const speech = new Speech((id) => (id === 'nobody' ? undefined : `${id}.mp3`)), to = mouth();
  Object.assign(speech, { on: true, mouth: to });
  return { speech, to };
}
beforeEach(() => {
  vi.useFakeTimers();
  asked.length = 0;
  answer = () => Promise.resolve(new Response(silence()));
  vi.stubGlobal('fetch', vi.fn((url: string) => { asked.push(url); return answer(url); }));
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

it('says one line after another, and fetches each only once', async () => {
  const { speech, to } = begin(), over = vi.fn();
  speech.ready(['one', 'two']);
  void speech.say(['one', 'two'])?.then(over);
  await settle();
  expect([to.speak.mock.calls.length, speech.goesOn]).toEqual([1, true]);
  to.over();
  await settle();
  expect([to.speak.mock.calls.length, speech.goesOn]).toEqual([2, true]);
  expect(over).not.toHaveBeenCalled();
  to.over();
  await settle();
  expect([over.mock.calls.length, speech.goesOn]).toEqual([1, false]);
  expect(asked).toEqual(['one.mp3', 'two.mp3']);
});
it('has the next two lines on their way while one is said, and goes on from wherever a tap has led', async () => {
  const { speech } = begin(), come = new Map<string, () => void>();
  answer = (url) => new Promise((there) => { come.set(url, () => { there(new Response(silence())); }); });
  speech.ready(['a', 'b', 'c', 'd', 'e', 'f', 'g']);
  expect(asked).toEqual(['a.mp3', 'b.mp3', 'c.mp3']);
  come.get('a.mp3')?.();
  await settle();
  expect(asked.slice(3)).toEqual(['d.mp3']);
  void speech.say(['f']);
  // What was skipped comes last, and was only begun.
  expect(asked.slice(4)).toEqual(['f.mp3', 'g.mp3']);
  for (let n = 0; n < 9; n += 1) { for (const now of come.values()) now(); await settle(); }
  expect([...new Set(asked)].sort()).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((id) => `${id}.mp3`));
  expect(asked.filter((url) => url === 'a.mp3')).toHaveLength(1);
});
/** Files that never come, and which of them are still wanted. */
function slow(): () => string[] {
  const open = new Set<string>();
  vi.stubGlobal('fetch', vi.fn((url: string, { signal }: { signal: AbortSignal }) => new Promise((_, no) => { open.add(url); signal.addEventListener('abort', () => { open.delete(url); no(new Error('aborted')); }); })));
  return () => [...open];
}
it('has three files on their way at most, however fast somebody taps', () => {
  const { speech } = begin(), open = slow(), ids = Array.from({ length: 20 }, (_, n) => `line-${String(n)}`);
  speech.ready(ids);
  for (const [n, id] of ids.slice(0, 14).entries()) { void speech.say([id]); expect(open()).toEqual([n, n + 1, n + 2].map((at) => `line-${String(at)}.mp3`)); }
});
it('fetches nothing more once the scene has been left', async () => {
  const { speech } = begin(), open = slow();
  speech.ready(['one', 'two', 'three', 'four', 'five']);
  speech.leave();
  await settle();
  expect([open(), vi.mocked(fetch).mock.calls.length]).toEqual([[], 3]);
});
it('is over soon after a voice should have been, when the phone has taken the sound away', async () => {
  const { speech, to } = begin();
  void speech.say(['one']);
  await settle();
  await vi.advanceTimersByTimeAsync(61_400);
  expect(speech.goesOn).toBe(true);
  to.hush.mockClear();
  await vi.advanceTimersByTimeAsync(200);
  expect(speech.goesOn).toBe(false);
  // And the noises come back.
  expect(to.hush).toHaveBeenCalled();
});
it('tells within a moment and a half when nobody was heard, however many lines there are', async () => {
  const { speech } = begin(), over = vi.fn();
  answer = () => new Promise<Response>(() => undefined);
  void speech.say(['one', 'two', 'three'])?.then(over);
  await vi.advanceTimersByTimeAsync(1500);
  expect(over).toHaveBeenCalledExactlyOnceWith(false);
});
it('ends whoever speaks as soon as somebody else does, and does not go back to them', async () => {
  const { speech, to } = begin();
  void speech.say(['one', 'two']);
  await settle();
  void speech.say(['three']);
  await settle();
  expect(asked).toEqual(['one.mp3', 'two.mp3', 'three.mp3']);
  to.over();
  await settle();
  expect([to.speak.mock.calls.length, speech.goesOn]).toEqual([2, false]);
});
it('does not say what has come after the line was gone', async () => {
  const { speech, to } = begin();
  void speech.say(['one']);
  speech.hush();
  await settle();
  expect(to.speak).not.toHaveBeenCalled();
});
it.each([
  ['is missing', () => Promise.resolve(new Response('', { status: 404 }))], ['cannot be reached', () => Promise.reject(new TypeError('offline'))],
  ['is something else', () => Promise.resolve(new Response(new ArrayBuffer(3)))], ['takes too long', () => new Promise<Response>(() => undefined)],
])('goes on by the words alone when a file %s, and says the next one', async (_, first) => {
  const { speech, to } = begin(), over = vi.fn(), good = answer;
  answer = (url) => (url === 'one.mp3' ? first() : good(url));
  void speech.say(['one', 'two'])?.then(over);
  expect(speech.goesOn).toBe(false);
  await vi.advanceTimersByTimeAsync(1300);
  expect(to.speak).toHaveBeenCalledOnce();
  to.over();
  await settle();
  expect(over).toHaveBeenCalledOnce();
});
it('asks again for what could not be reached', async () => {
  const { speech, to } = begin(), good = answer;
  answer = () => Promise.reject(new TypeError('offline'));
  void speech.say(['one']);
  await settle();
  answer = good;
  void speech.say(['one']);
  await settle();
  expect([asked.length, to.speak.mock.calls.length]).toEqual([2, 1]);
});
it('fetches nothing that nobody has recorded, and nothing at all when it is turned off', async () => {
  const { speech, to } = begin();
  speech.ready(['nobody']);
  expect(speech.say(['nobody'])).toBeNull();
  expect(speech.say([])).toBeNull();
  speech.on = false;
  speech.ready(['one']);
  expect(speech.say(['one'])).toBeNull();
  await settle();
  expect([asked, to.speak.mock.calls]).toEqual([[], []]);
});
it('stops nothing where the words of the new story have not been loaded', () => {
  Object.assign(ours, { on: true, mouth: mouth() });
  expect(() => { ours.ready(['sos-dead']); }).not.toThrow();
  expect(ours.say(['sos-dead'])).toBeNull();
});
it('leaves no clock running once a line is over, or once nobody waits for it any more', async () => {
  const { speech, to } = begin(), over = vi.fn();
  void speech.say(['one'])?.then(over);
  await settle();
  to.over();
  await settle();
  expect([over.mock.calls.length, vi.getTimerCount()]).toEqual([1, 0]);
  answer = () => new Promise(() => undefined);
  void speech.say(['two'])?.then(over);
  await settle();
  expect(vi.getTimerCount()).toBe(1);
  speech.leave();
  await settle();
  expect([over.mock.calls.length, vi.getTimerCount()]).toEqual([2, 0]);
});
it('does not let a line that wakes up too late end the wait of the next one', async () => {
  const { speech, to } = begin(), wakes: (() => void)[] = [];
  answer = () => new Promise(() => undefined);
  Object.assign(to, { awake: false, whenAwake: () => new Promise<void>((wake) => { wakes.push(wake); }) });
  void speech.say(['one']);
  await vi.advanceTimersByTimeAsync(1200);
  expect(wakes.length).toBe(1);
  void speech.say(['two']);
  wakes[0]?.();
  await settle();
  speech.leave();
  await settle();
  expect(vi.getTimerCount()).toBe(0);
});
