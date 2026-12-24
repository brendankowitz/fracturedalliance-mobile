import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { newGame } from '@game/newGame';
import { Session } from '../Session';
import { Load } from './Load';

// jsdom has no pointers to capture.
HTMLElement.prototype.hasPointerCapture = () => false;
beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

const CALL = { id: 'x', who: 'marlow', lines: [], replies: [], waits: true } as unknown as Parameters<Session['take']>[0];
it.each(['a call', 'the menu'])('lets go when %s opens under a still finger, and must be pressed anew', (what) => {
  const session = new Session(newGame('1', 3), ['1-hello'], false);
  session.call = null;
  let sold = 0;
  render(<Load session={session} label="Load" able missing="" load={(crates) => { sold += crates; return true; }} />);
  const button = screen.getByRole('button');
  fireEvent.pointerDown(button);
  vi.advanceTimersByTime(400);
  const before = sold;
  expect(before).toBeGreaterThan(2);
  if (what === 'a call') session.take(CALL); else session.setMenu(true);
  vi.advanceTimersByTime(1200);
  expect(sold).toBe(before);
  session.call = null;
  session.setMenu(false);
  vi.advanceTimersByTime(1200);
  expect(sold).toBe(before);
  fireEvent.pointerDown(button);
  expect(sold).toBe(before + 1);
});
it('says what is missing', () => {
  render(<Load session={new Session(newGame('1', 3), [], false)} label="Load" able={false} missing="No greyline in store" load={() => false} />);
  expect(screen.getByRole('button').textContent).toContain('No greyline in store');
});
