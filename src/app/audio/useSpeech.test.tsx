import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { speech } from './speech';
import { useSpeech } from './useSpeech';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
it('says what is new, lets it finish while there is nothing new, and ends it when what comes next has no voice', () => {
  const say = vi.spyOn(speech, 'say').mockReturnValue(null), { rerender } = renderHook(({ ids }: { ids: readonly string[] | null }) => { useSpeech(ids); }, { initialProps: { ids: [] as readonly string[] | null } });
  expect(say).not.toHaveBeenCalled();
  for (const ids of [['a', 'b'], ['a', 'b'], null, ['a', 'b'], [], ['c']]) rerender({ ids });
  expect(say.mock.calls).toEqual([[['a', 'b']], [[]], [['c']]]);
});
