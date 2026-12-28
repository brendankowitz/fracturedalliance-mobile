import { beforeEach, expect, it, vi } from 'vitest';
import type { Screen } from '../Game';
import { AT_MOST, FIGHT_AGAIN, FIGHT_OVER, Music, QUIET, TITLE_AGAIN, TOO_LATE, TRY_AGAIN } from './music';

vi.mock('./tunes', () => ({ tuneUrl: (piece: string) => piece }));
let ends: (() => void) | null = null;
const said: string[] = [];
const player = {
  awake: true,
  decode: (file: ArrayBuffer) => Promise.resolve(file as unknown as AudioBuffer),
  playMusic: (sound: AudioBuffer) => { said.push(sound as unknown as string); return new Promise<void>((over) => { ends = over; }); },
  stopMusic: () => { said.push('stop'); ends?.(); ends = null; },
};
const settle = async (): Promise<void> => { for (let n = 0; n < 12; n += 1) await Promise.resolve(); };
let music: Music;
const at = async (screen: Screen, seconds = 0.125, fought = false): Promise<string[]> => { music.step(seconds, screen, fought); await settle(); return said.splice(0); };
const end = async (): Promise<void> => { ends?.(); ends = null; await settle(); };
beforeEach(() => {
  said.length = 0; ends = null; player.awake = true;
  vi.stubGlobal('fetch', vi.fn((url: string) => Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(url) })));
  music = new Music(player);
  music.on = true;
});

it('waits for the first touch, plays the title theme on into the game, and is then quiet for a while', async () => {
  player.awake = false;
  expect(await at('title', 500)).toEqual([]);
  player.awake = true;
  expect(await at('title')).toEqual(['title']);
  for (const screen of ['captain', 'name', 'flight', 'play'] as const) expect(await at(screen, 10)).toEqual([]);
  await end();
  expect(await at('play', QUIET - 1)).toEqual([]);
  expect(await at('play', 1)).toEqual(['calm-1']);
  await end();
  expect(await at('play', QUIET)).toEqual(['calm-2']);
  await end();
  expect(await at('play', QUIET)).toEqual(['calm-1']);
});
it('plays the title theme again only after a longer while', async () => {
  await at('title'); await end();
  expect(await at('title', TITLE_AGAIN - 1)).toEqual([]);
  expect(await at('title', 1)).toEqual(['title']);
});
it('begins with the title theme for whoever is in the game with the first touch', async () => { expect(await at('play')).toEqual(['title']); });
it('changes over for a fight, dies away after it, and does not do so for every one', async () => {
  await at('play');
  expect(await at('play', 1, true)).toEqual(['stop', 'battle']);
  expect(await at('play', 20, true)).toEqual([]);
  // The next wave is close behind.
  expect(await at('play', FIGHT_OVER - 1)).toEqual([]);
  expect(await at('play', 1, true)).toEqual([]);
  expect(await at('play', FIGHT_OVER)).toEqual(['stop']);
  expect(await at('play', 5, true)).toEqual([]);
  expect(await at('play', FIGHT_AGAIN, true)).toEqual(['battle']);
});
it('leaves scenes to the voices, and lets a piece go on after a contract', async () => {
  await at('title');
  expect(await at('plate', 1)).toEqual([]);
  expect(await at('recording')).toEqual(['stop']);
  expect(await at('recording', 1000)).toEqual([]);
  expect(await at('lost', 1000)).toEqual([]);
});
it.each(['recording', 'parting', 'finale', 'guest'] as const)('has none in the scene %s', async (screen) => {
  await at('title');
  expect(await at(screen)).toEqual(['stop']);
  expect(await at(screen, 1000)).toEqual([]);
});
it('has none where somebody speaks in the middle of the game', async () => {
  const spoken = async (fought: boolean): Promise<string[]> => { music.step(1000, 'play', fought, true); await settle(); return said.splice(0); };
  await at('play');
  expect(await spoken(false)).toEqual(['stop']);
  expect(await spoken(false)).toEqual([]);
  expect(await spoken(true)).toEqual([]);
});
it('is silent as soon as it is turned off', async () => {
  await at('title');
  music.on = false;
  expect(said.splice(0)).toEqual(['stop']);
  expect(await at('title', 1000)).toEqual([]);
});
it('is silent at once also when it is turned off while it dies away', async () => {
  await at('title');
  expect(await at('recording')).toEqual(['stop']);
  music.on = false;
  expect(said.splice(0)).toEqual(['stop']);
  music.on = false;
  expect(said).toEqual([]);
});
it('gives a piece its time, however long the game has been on', async () => {
  await at('title'); await end();
  await at('play', TOO_LATE * 10);
  await end();
  const wait = vi.fn<(url: string, how: { signal: AbortSignal }) => Promise<unknown>>(() => new Promise(() => undefined));
  vi.stubGlobal('fetch', wait);
  await at('play', QUIET);
  await at('play', 1);
  expect(wait.mock.calls.map(([, { signal }]) => signal.aborted)).toEqual([false]);
});
it('plays at once for whoever turns it on again, and is not begun anew by being told so twice', async () => {
  await at('title');
  music.on = false;
  said.length = 0;
  music.on = true;
  expect(await at('title')).toEqual(['title']);
  await end();
  music.on = true;
  expect(await at('title')).toEqual([]);
});
it('gives up on a piece that takes too long, and asks for it again later', async () => {
  const wait = vi.fn((_: string, { signal }: { signal: AbortSignal }) => new Promise((_there, gone) => { signal.addEventListener('abort', () => { gone(new Error('enough')); }); }));
  vi.stubGlobal('fetch', wait);
  await at('title');
  await at('title', TOO_LATE - 1);
  expect(wait.mock.calls.map(([, { signal }]) => signal.aborted)).toEqual([false]);
  await at('title', 1);
  await at('title', TRY_AGAIN - 1);
  expect(wait.mock.calls.map(([, { signal }]) => signal.aborted)).toEqual([true]);
  await at('title', 1);
  expect(wait).toHaveBeenCalledTimes(2);
  // A scene does not wait for what it has no use for.
  await at('guest');
  expect(wait.mock.calls.map(([, { signal }]) => signal.aborted)).toEqual([true, true]);
});
it('goes on to other pieces when one is lost while it is decoded', async () => {
  const decode = vi.spyOn(player, 'decode').mockReturnValueOnce(new Promise(() => undefined));
  await at('play');
  expect(await at('play', TOO_LATE)).toEqual([]);
  expect(await at('play', QUIET)).toEqual(['calm-1']);
  decode.mockRestore();
});
it('asks less and less often for a piece that never comes, and goes on to the others', async () => {
  const asked: string[] = [];
  vi.stubGlobal('fetch', vi.fn((url: string) => { asked.push(url); return Promise.resolve(url === 'title' ? { ok: false } : { ok: true, arrayBuffer: () => Promise.resolve(url) }); }));
  for (let n = 0; n < 20 * 60; n += 1) await at('title', 1);
  expect(asked).toEqual(Array.from({ length: 6 }, () => 'title'));
  expect(await at('play', 1)).toEqual(['calm-1']);
  asked.length = 0;
  vi.stubGlobal('fetch', vi.fn((url: string) => { asked.push(url); return Promise.resolve({ ok: false }); }));
  await end();
  for (let n = 0; n < 5 * 60 * 60; n += 10) await at('play', 10);
  expect(asked).not.toContain('title');
  expect(asked.length).toBeGreaterThan(30);
  expect(asked.length).toBeLessThan(100);
  // However long there was no net, it is not long before there is music again.
  vi.stubGlobal('fetch', vi.fn((url: string) => Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(url) })));
  expect(await at('play', AT_MOST)).toHaveLength(1);
});
