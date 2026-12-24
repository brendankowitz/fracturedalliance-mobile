import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { newProfile } from '@progress/profile';
import { App } from './App';
import { Game } from './Game';

const board = vi.hoisted(() => ({ tap: vi.fn(() => ({ type: 'away' })), resize: vi.fn(), draw: vi.fn(), events: vi.fn(), destroy: vi.fn() }));
vi.mock('@render/Stage', () => ({
  Stage: { create: () => Promise.resolve({ scene: board, shown: 'board', flight: null, onFrame: vi.fn(), onGraphics: vi.fn(), show: vi.fn(), leave: vi.fn() }) },
}));
vi.stubGlobal('matchMedia', () => new EventTarget());
vi.stubGlobal('ResizeObserver', class { observe = vi.fn(); disconnect = vi.fn(); });

it('taps the rock only with a finger that went down on it', async () => {
  const game = new Game({ read: () => JSON.stringify({ ...newProfile(3), flown: true, heard: [] }), write: () => undefined });
  render(<App game={game} />);
  fireEvent.click(await screen.findByTestId('start'));
  fireEvent.click(screen.getByTestId('answer'));
  const rock = screen.getByTestId('board'), button = screen.getByRole('button', { name: 'Trade' });

  // Down on a button, dragged off it, and lifted over the rock.
  fireEvent.pointerDown(button, { pointerId: 1 });
  fireEvent.pointerUp(rock, { pointerId: 1 });
  expect(board.tap).not.toHaveBeenCalled();

  fireEvent.pointerDown(rock, { pointerId: 1 });
  fireEvent.pointerUp(rock, { pointerId: 2 });
  expect(board.tap).not.toHaveBeenCalled();
  fireEvent.pointerUp(rock, { pointerId: 1 });
  expect(board.tap).toHaveBeenCalledTimes(1);

  // Down on the rock and lifted over a button. The same finger's next touch is a new one.
  fireEvent.pointerDown(rock, { pointerId: 1 });
  fireEvent.pointerUp(button, { pointerId: 1 });
  fireEvent.pointerDown(button, { pointerId: 1 });
  fireEvent.pointerUp(rock, { pointerId: 1 });
  expect(board.tap).toHaveBeenCalledTimes(1);
});
