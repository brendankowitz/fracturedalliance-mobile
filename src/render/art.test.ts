import { Assets, Texture } from 'pixi.js';
import { afterEach, expect, it, vi } from 'vitest';
import { AGAIN, loadArt } from './art';

afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

it('waits a while before it asks again for a picture that did not come', async () => {
  let there = false;
  const asked: string[] = [];
  vi.spyOn(Texture, 'from').mockReturnValue(Texture.WHITE);
  vi.spyOn(Assets, 'get').mockImplementation((() => Texture.WHITE) as unknown as typeof Assets.get);
  vi.spyOn(Assets, 'load').mockImplementation(((what: { alias: string } | unknown[]) => {
    if (Array.isArray(what)) return Promise.resolve({});
    asked.push(what.alias);
    return there ? Promise.resolve(Texture.WHITE) : Promise.reject(new Error('No signal'));
  }) as typeof Assets.load);
  const art = await loadArt(), frame = async (): Promise<number[]> => { const got = [art.turning('contempt').length, art.strip('trail', 8).length]; await Promise.resolve(); await Promise.resolve(); return got; };
  vi.useFakeTimers();
  for (let n = 0; n < 60; n += 1) await frame();
  expect(asked).toEqual(['turn-contempt', 'trail']);
  there = true;
  vi.advanceTimersByTime(AGAIN);
  for (let n = 0; n < 60; n += 1) await frame();
  expect(asked).toEqual(['turn-contempt', 'trail', 'turn-contempt', 'trail']);
  expect(await frame()).toEqual([24, 8]);
});
