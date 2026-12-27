/** What the rock view says and offers on rocks that lie together is one and the same. */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { addColony, homes, siteOf } from '@game/belt';
import { cellOf } from '@game/board';
import { BUILD_TICKS, DAY } from '@game/content';
import { newGame } from '@game/newGame';
import { newBuilding, newColony, type Colony, type GameState } from '@game/state';
import { advice } from '../advice';
import { Session } from '../Session';
import { nameOf } from '../tells/belt';
import { rockView } from './RockView';

/** The rock of the Elder beside ours, on the right or on the left, with room and with so many people. */
function place(people: number, x = 214): { state: GameState; there: Colony } {
  const state = newGame('6', 5), theirs = state.rocks.find(({ owner }) => owner === 'grund');
  if (theirs === undefined) throw new Error('No Elder');
  state.rocks.splice(state.rocks.indexOf(theirs), 1);
  const spot = state.belt.map.find(({ id }) => id === theirs.rock);
  if (spot === undefined) throw new Error('Not on the map');
  const there = newColony(spot.id, 'us', siteOf(state, spot), people, state.nextId);
  Object.assign(spot, { owner: 'us', seen: true });
  addColony(state, there);
  state.joining.pieces = [{ rock: there.rock, who: 'grund', how: 'pushed', at: { x, y: -134 }, carts: [] }];
  ['solar', 'solar', 'habitat', 'life', 'water'].forEach((kind, n) => { there.buildings.push({ ...newBuilding(8000 + n, kind as 'solar', cellOf(1, n), DAY + BUILD_TICKS), on: true }); });
  state.nextId = 9000;
  state.rocks[0].people = 8;
  return { state, there };
}
/** A third rock of ours, which lies somewhere else. */
function third(state: GameState, people: number): Colony {
  const spot = state.belt.map.find(({ owner }) => owner === null);
  if (spot === undefined) throw new Error('No free rock');
  const far = newColony(spot.id, 'us', siteOf(state, spot), people, 9100);
  Object.assign(spot, { owner: 'us', seen: true });
  addColony(state, far);
  return far;
}
function show(state: GameState, rock: number): Session {
  const session = new Session(state, [], false);
  session.visit(rock);
  render(<><rockView.Panel session={session} />{rockView.Over !== undefined && <rockView.Over session={session} />}</>);
  return session;
}
const card = (): HTMLElement | null => screen.queryByTestId('movers');



it('offers people wherever the advice asks for them, also when only another mine wants them', () => {
  const { state, there } = place(2);
  there.buildings.push({ ...newBuilding(8010, 'mine', cellOf(3, 3), DAY + BUILD_TICKS), on: true });
  expect(advice(state, there)).toMatch(/Send more over\.$/);
  show(state, there.rock);
  expect(card()?.textContent).toMatch(/^Send people\d from Anvil/);
});
it('sends them from Anvil alone while they fit, and names the rock that has none to spare', () => {
  const { state, there } = place(0);
  state.rocks[0].people = 1;
  expect(advice(state, there)).toBe('Nobody lives here. No other rock of ours can spare anybody yet.');
  show(state, there.rock);
  expect(card()?.textContent).toBe('Send peopleToo few on Anvil');
  expect((card() as HTMLButtonElement).disabled).toBe(true);
});
it('points to Scan, and offers nothing here, when only a rock far away can spare them', () => {
  const { state, there } = place(0);
  state.rocks[0].people = 1;
  third(state, 8);
  expect(advice(state, there)).toBe('Nobody lives here. Send people over, in Scan.');
  show(state, there.rock);
  expect(card()).toBeNull();
});
it('says which rock it means while both are on the screen', () => {
  const { state, there } = place(0);
  expect(advice(state, there, true)).toBe(`${nameOf(state, there.rock)}: Nobody lives here. Send people over.`);
});
it.each([[214, '‹ Anvil'], [-246, 'Anvil ›']] as const)('has a button to Anvil that points to where it lies: from %i, %s', (x, name) => {
  const { state, there } = place(4, x), session = show(state, there.rock);
  expect(homes(state)).toHaveLength(2);
  const button = screen.getByRole('button', { name: /^Go to Anvil/ });
  expect(button.textContent).toContain(name);
  fireEvent.click(button);
  expect(session.rock).toBe(0);
});
it('steps back at once, also while nothing moves', () => {
  const { state } = place(4), session = show(state, 0);
  session.setSpeed(0);
  const before = session.version;
  fireEvent.click(screen.getByTestId('all'));
  expect(session.looks.board).toMatchObject({ all: true });
  expect(session.version).toBeGreaterThan(before);
});
it('writes the name of a rock with a capital where it stands alone, and as it is inside a sentence', () => {
  const { state, there } = place(2), spot = state.belt.map.find(({ id }) => id === there.rock);
  if (spot === undefined) throw new Error('Not on the map');
  Object.assign(spot, { name: 'the Hold' });
  const session = show(state, 0), button = screen.getByRole('button', { name: /^Go to the Hold/ });
  expect(button.textContent).toContain('The Hold');
  fireEvent.click(button);
  expect(session.rock).toBe(there.rock);
  cleanup();
  show(state, there.rock);
  expect(screen.getByRole('heading', { name: 'The Hold' })).toBeTruthy();
});
