import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { captainsFor } from '@progress/profile';
import { CAPTAINS } from '../../story/captains';
import { speech } from '../audio/speech';
import { Game } from '../Game';
import { CaptainScreen } from './Captains';

beforeEach(() => { vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => undefined })); vi.stubGlobal('ResizeObserver', class { observe = vi.fn(); disconnect = vi.fn(); }); });
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it('lets whoever is looked at say who they are, and only them', () => {
  const said: string[] = [], hush = vi.spyOn(speech, 'hush');
  vi.spyOn(speech, 'say').mockImplementation((ids) => { said.push(...ids); return null; });
  const ready = vi.spyOn(speech, 'ready').mockImplementation(() => undefined);
  const game = new Game({ read: () => null, write: () => undefined });
  game.offer = 5;
  const three = captainsFor(5), [first, , third] = three, { unmount } = render(<CaptainScreen game={game} />);
  if (first === undefined || third === undefined) throw new Error('There are three');
  expect(ready).toHaveBeenCalledWith(three.map((id) => `pick-${id}`));
  expect(said).toEqual([`pick-${first}`]);
  fireEvent.click(screen.getByRole('button', { name: CAPTAINS[third].name }));
  expect(said).toEqual([`pick-${first}`, `pick-${third}`]);
  expect(screen.getByText(`“${CAPTAINS[third].says}”`)).toBeTruthy();
  hush.mockClear();
  unmount();
  expect(hush).toHaveBeenCalled();
});
