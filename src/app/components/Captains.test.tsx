import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { captainsFor } from '@progress/profile';
import { CAPTAINS } from '../../story/captains';
import { speech } from '../audio/speech';
import { Game } from '../Game';
import { CaptainScreen } from './Captains';

beforeEach(() => { vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => undefined })); vi.stubGlobal('ResizeObserver', class { observe = vi.fn(); disconnect = vi.fn(); }); });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it('lets whoever is looked at say who they are, once, and only them', async () => {
  const said: string[] = [], hush = vi.spyOn(speech, 'hush');
  const say = vi.spyOn(speech, 'say').mockImplementation((ids) => { said.push(...ids); return Promise.resolve(true); });
  const ready = vi.spyOn(speech, 'ready').mockImplementation(() => undefined);
  const game = new Game({ read: () => null, write: () => undefined });
  game.offer = 5;
  const three = captainsFor(5), [first, , third] = three, { unmount } = render(<CaptainScreen game={game} />);
  if (first === undefined || third === undefined) throw new Error('There are three');
  expect(ready).toHaveBeenCalledWith(three.map((id) => `pick-${id}`));
  expect(said).toEqual([`pick-${first}`]);
  await act(async () => { await Promise.resolve(); });
  fireEvent.click(screen.getByRole('button', { name: CAPTAINS[third].name }));
  expect(said).toEqual([`pick-${first}`, `pick-${third}`]);
  expect(screen.getByText(`“${CAPTAINS[third].says}”`)).toBeTruthy();
  await act(async () => { await Promise.resolve(); });
  // Whoever has spoken is only looked at the next time, and still nobody speaks over them.
  for (const again of [first, third]) {
    say.mockClear();
    fireEvent.click(screen.getByRole('button', { name: CAPTAINS[again].name }));
    expect(screen.getByText(`“${CAPTAINS[again].says}”`)).toBeTruthy();
    expect(say.mock.calls.flatMap(([ids]) => ids)).toEqual([]);
  }
  expect(said).toEqual([`pick-${first}`, `pick-${third}`]);
  // Other captains are offered, and it is their lines that have to come.
  act(() => { game.offer = 6; fireEvent.click(screen.getByRole('button', { name: CAPTAINS[first].name })); });
  expect(ready).toHaveBeenLastCalledWith(captainsFor(6).map((id) => `pick-${id}`));
  hush.mockClear();
  unmount();
  expect(hush).toHaveBeenCalled();
  expect(ready).toHaveBeenLastCalledWith([]);
});
