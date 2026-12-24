import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Boundary } from './Boundary';

const again = vi.fn();
beforeEach(() => { vi.stubGlobal('again', again); sessionStorage.clear(); });
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });
function Bad(): ReactElement { throw new Error('A bad save'); }

it('starts afresh from the net, and says nothing of clearing the save before that has been tried', () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  render(<Boundary broke={vi.fn()} clear={vi.fn()}><Bad /></Boundary>);
  expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual(['Try again']);
  expect(screen.queryByText(/damaged/)).toBeNull();
  fireEvent.click(screen.getByText('Try again'));
  expect(again).toHaveBeenCalledOnce();
  // It can take a while on a slow line.
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'One moment' }).disabled).toBe(true);
});
it('then offers to clear the save, and does so only when asked twice', () => {
  sessionStorage.setItem('fractured-alliance.afresh', 'yes');
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  let now = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  const broke = vi.fn(), clear = vi.fn();
  render(<Boundary broke={broke} clear={clear}><Bad /></Boundary>);
  expect(broke).toHaveBeenCalledOnce();
  expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual(['Try again', 'Clear the save']);
  fireEvent.click(screen.getByText('Clear the save'));
  expect(clear).not.toHaveBeenCalled();
  // A fast double tap is still one tap.
  fireEvent.click(screen.getByText('Really lose everything?'));
  expect(clear).not.toHaveBeenCalled();
  now += 1000;
  fireEvent.click(screen.getByText('Really lose everything?'));
  expect(clear).toHaveBeenCalledOnce();
});
