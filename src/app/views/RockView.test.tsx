import { act, fireEvent, render, screen } from '@testing-library/react';
import type { Board } from '@render/Board';
import { expect, it, vi } from 'vitest';
import { fits } from '@game/colony';
import { BUILD_TICKS, DAY } from '@game/content';
import { newGame } from '@game/newGame';
import { PLAIN } from '@game/rules';
import { newBuilding } from '@game/state';
import { step } from '@game/step';
import { Session } from '../Session';
import { rockView, tapRock } from './RockView';

it('says for how many days a deep vein still lasts', () => {
  const state = newGame('2', 4, { ...PLAIN, blueprints: ['veins'] }), [anvil] = state.rocks, cell = anvil.site.seams.findIndex((ore) => ore !== null);
  anvil.buildings.push(newBuilding(99, 'mine', cell, BUILD_TICKS));
  for (let n = 0; n < 3 * DAY; n += 1) step(state);
  const session = new Session(state, [], false);
  session.looks.board = { kind: null, cell };
  render(<rockView.Panel session={session} />);
  screen.getByText(/for 3[78] days more/);
});

it('shows how far off the plans are wherever they are waited for, and lights the card up when they are here', () => {
  const state = newGame('2', 4), [anvil] = state.rocks, session = new Session(state, [], false), panel = <rockView.Panel session={session} />;
  state.credits = 900;
  const cell = anvil.site.seams.findIndex((seam, n) => seam === null && fits(state, anvil, 'popgun', n)), { rerender } = render(panel), again = (kind: 'turret' | null, at: number | null = null): void => { session.looks.board = { kind, cell: at }; rerender(<rockView.Panel session={session} key={Math.random()} />); };
  anvil.buildings.push(newBuilding(99, 'popgun', cell, BUILD_TICKS));
  again('turret');
  expect(screen.getByTestId('plans').textContent).toBe('Order the plans, 300Lands in 7 days');
  screen.getByText('Then 300 each, or 150 on a pop gun');
  // The first tap only asks, and it can be thought better of.
  act(() => { fireEvent.click(screen.getByTestId('plans')); });
  act(() => { fireEvent.click(screen.getByText('Not yet')); });
  expect(state.credits).toBe(900);
  act(() => { fireEvent.click(screen.getByTestId('plans')); });
  const now = vi.spyOn(performance, 'now').mockReturnValue(performance.now() + 400);
  act(() => { fireEvent.click(screen.getByTestId('pay')); });
  now.mockRestore();
  expect(state.credits).toBe(600);
  again('turret');
  expect(screen.getByTestId<HTMLButtonElement>('plans').disabled).toBe(true);
  again(null, cell);
  expect(screen.getByTestId<HTMLButtonElement>('upgrade').disabled).toBe(true);
  expect(screen.getByTestId('upgrade').textContent).toContain('Plans in 7 days');
  again(null);
  const twin = (): HTMLElement => screen.getByRole('button', { name: /^Twin turret/ });
  expect(twin().textContent).toContain('Plans in7 days');
  Element.prototype.scrollIntoView = vi.fn();
  for (let n = 0; n < 8 * DAY && state.plans.coming.length > 0; n += 1) { session.call = null; session.advance(1 / 30); }
  again(null);
  expect(session.note).toBe('The twin turret plans are here.');
  expect(twin().classList).toContain('fresh');
});

it('holds no ground for what has no plans yet: a tap there lets go of the plans', () => {
  const state = newGame('2', 4), [anvil] = state.rocks, session = new Session(state, [], false), cell = anvil.site.seams.findIndex((seam, n) => seam === null && fits(state, anvil, 'popgun', n));
  const board = { tap: () => ({ type: 'cell', cell }) } as unknown as Board;
  session.looks.board = { kind: null, cell };
  render(<rockView.Panel session={session} />);
  fireEvent.click(screen.getByRole('button', { name: /^Twin turret/ }));
  expect(session.looks.board).toEqual({ kind: 'turret', cell: null });
  tapRock(session, board, { x: 0, y: 0 });
  expect(session.looks.board).toEqual({ kind: null, cell });
});
