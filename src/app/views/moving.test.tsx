import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { flightPlan } from '@game/move';
import type { GameState } from '@game/state';
import { ready } from '../../../tests/balance/rammer';
import { Session } from '../Session';
import { MoveCard } from './moving';

vi.mock('@render/pictures', () => ({ urlOf: (name: string) => name }));
const card = (state: GameState, y: number): string => {
  const { unmount } = render(<MoveCard session={new Session(state, [], true)} spot={{ x: 20, y, beside: null }} back={() => undefined} gone={() => undefined} />), text = screen.getByTestId('card').textContent;
  unmount();
  return text;
};

it('says how many haulers a flight misses', () => {
  const state = ready(3, { strength: 4, engines: 1 }), [anvil] = state.belt.map;
  if (anvil === undefined) throw new Error('No map');
  state.belt.map = [anvil];
  state.rocks[0].stores.ember = 90;
  anvil.x = 20;
  anvil.y = 130;
  const missed = [122, 90, 20].map((y) => flightPlan(state, { x: 20, y }, null).missed);
  expect(missed).toEqual([0, 1, 2]);
  expect(card(state, 122)).toContain('The hauler finds us');
  expect(card(state, 90)).toContain('We miss the next hauler.');
  expect(card(state, 20)).toContain('We miss the next 2 haulers.');
});
