import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { Boundary } from './Boundary';

afterEach(() => { vi.restoreAllMocks(); });
function Bad(): ReactElement { throw new Error('A bad save'); }

it('offers another try, and clears the save only when asked twice', () => {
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
