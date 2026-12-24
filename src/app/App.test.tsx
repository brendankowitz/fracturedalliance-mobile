import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { deal, newProfile, type Profile } from '@progress/profile';
import { App } from './App';
import { Game } from './Game';

const board = vi.hoisted(() => ({ tap: vi.fn(() => ({ type: 'away' })), resize: vi.fn(), draw: vi.fn(), events: vi.fn(), destroy: vi.fn() }));
vi.mock('@render/Stage', () => ({
  Stage: { create: () => Promise.resolve({ scene: board, shown: 'board', flight: null, onFrame: vi.fn(), onGraphics: vi.fn(), hurry: vi.fn(), show: vi.fn(), leave: vi.fn() }) },
}));
vi.stubGlobal('matchMedia', () => new EventTarget());
vi.stubGlobal('ResizeObserver', class { observe = vi.fn(); disconnect = vi.fn(); });

it('taps the rock only with a finger that went down on it', async () => {
  const profile: Profile = { ...newProfile(3), flown: true, heard: [] }, game = new Game({ read: () => JSON.stringify({ ...profile, run: deal(profile) }), write: () => undefined });
  render(<App game={game} />);
  fireEvent.click(await screen.findByTestId('start'));
  fireEvent.click(screen.getByTestId('answer'));
  const rock = screen.getByTestId('board'), button = screen.getByRole('button', { name: 'Trade' });
  let under: Element = rock;
  document.elementFromPoint = () => under;

  // Down on a button, dragged off it, and lifted over the rock.
  fireEvent.pointerDown(button, { pointerId: 1 });
  fireEvent.pointerUp(rock, { pointerId: 1 });
  expect(board.tap).not.toHaveBeenCalled();

  fireEvent.pointerDown(rock, { pointerId: 1 });
  fireEvent.pointerUp(rock, { pointerId: 2 });
  expect(board.tap).not.toHaveBeenCalled();
  fireEvent.pointerUp(rock, { pointerId: 1 });
  expect(board.tap).toHaveBeenCalledTimes(1);

  // A touch that began on the rock and ends on a panel is still sent to the rock.
  under = button;
  fireEvent.pointerDown(rock, { pointerId: 1 });
  fireEvent.pointerUp(rock, { pointerId: 1 });
  expect(board.tap).toHaveBeenCalledTimes(1);
  under = rock;

  // Down on the rock and lifted over a button. The same finger's next touch is a new one.
  fireEvent.pointerDown(rock, { pointerId: 1 });
  fireEvent.pointerUp(button, { pointerId: 1 });
  fireEvent.pointerDown(button, { pointerId: 1 });
  fireEvent.pointerUp(rock, { pointerId: 1 });
  expect(board.tap).toHaveBeenCalledTimes(1);
});

it('takes a held Enter as one press', async () => {
  render(<App game={new Game({ read: () => JSON.stringify({ ...newProfile(3), flown: true }), write: () => undefined })} />);
  const start = await screen.findByTestId('start');
  // It is prevented when this returns false.
  expect(fireEvent.keyDown(start, { key: 'Enter' })).toBe(true);
  expect(fireEvent.keyDown(start, { key: 'Enter', repeat: true })).toBe(false);
});
