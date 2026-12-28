import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { speech } from './speech';
import { useHello, useSpeech } from './useSpeech';

afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); });
it('says what is new, lets it finish while there is nothing new, and ends it when what comes next has no voice', () => {
  const say = vi.spyOn(speech, 'say').mockReturnValue(null), { rerender } = renderHook(({ ids }: { ids: readonly string[] | null }) => { useSpeech(ids); }, { initialProps: { ids: [] as readonly string[] | null } });
  expect(say).not.toHaveBeenCalled();
  for (const ids of [['a', 'b'], ['a', 'b'], null, ['a', 'b'], [], ['c']]) rerender({ ids });
  expect(say.mock.calls).toEqual([[['a', 'b']], [[]], [['c']]]);
});
it('lets somebody say hello again who was not heard, because their voice was too slow or they were left too soon, and nobody who was', async () => {
  vi.useFakeTimers();
  const spoke: number[] = [], sizes: Readonly<Record<string, number>> = { union: 1, racer: 2 };
  // Two seconds for every voice, which is too late.
  vi.stubGlobal('fetch', (url: string) => new Promise((there) => { setTimeout(() => { there(new Response(new ArrayBuffer(sizes[/pick-([a-z]+)/.exec(url)?.[1] ?? ''] ?? 9))); }, 2000); }));
  Object.assign(speech, { on: true, mouth: { awake: true, left: 60, whenAwake: () => Promise.resolve(), hush: () => undefined, decode: (file: ArrayBuffer) => Promise.resolve(file.byteLength), speak: (sound: number) => { spoke.push(sound); return new Promise(() => undefined); } } });
  speech.ready(['pick-union', 'pick-racer']);
  const { rerender } = renderHook(({ id }) => { useHello(id); }, { initialProps: { id: 'pick-union' } }), look = async (id: string, ms: number): Promise<void> => { rerender({ id }); await vi.advanceTimersByTimeAsync(ms); };
  await vi.advanceTimersByTimeAsync(1500);
  expect(spoke).toEqual([]);
  await look('pick-racer', 100);
  await vi.advanceTimersByTimeAsync(900);
  expect(spoke).toEqual([2]);
  // Now both are there. The first gets another try, and whoever was cut off has been heard.
  await look('pick-union', 100);
  expect(spoke).toEqual([2, 1]);
  await look('pick-racer', 100);
  await look('pick-union', 100);
  expect(spoke).toEqual([2, 1]);
  speech.leave();
  Object.assign(speech, { on: false, mouth: null });
});
