import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { newGame } from '@game/newGame';
import { PLAIN } from '@game/rules';
import { newBuilding } from '@game/state';
import { NEW_TALE } from '@game/tale';
import type { Barrage } from '@render/Barrage';
import { CONTRACT_STORY } from '../../story/contracts';
import { Session } from '../Session';
import { loadTale } from '../story/told';
import { barrageView } from './BarrageView';

function aiming(): Session {
  const state = newGame('5b', 4), [anvil] = state.rocks;
  anvil.buildings.push({ ...newBuilding(900, 'silo', 0, 1e6), on: true });
  state.barrage.stock.blast = 4;
  state.barrage.sent = 9;
  const session = new Session(state, [...CONTRACT_STORY['5b'].opening, ...CONTRACT_STORY['5b'].mid].map(({ id }) => id), true);
  session.view = 'barrage';
  render(<barrageView.Panel session={session} />);
  return session;
}

it('forgets half a line when a call or the menu takes the finger away', () => {
  const session = aiming(), scene = { aim: (at: unknown) => at } as unknown as Barrage, drag = (phase: 'move' | 'cancel'): void => { barrageView.drag?.(session, scene, { from: { x: 0, y: 0 }, to: { x: 90, y: 0 }, held: null, phase }); };
  drag('move');
  expect(session.looks.barrage.to).not.toBeNull();
  drag('cancel');
  expect(session.looks.barrage).toMatchObject({ from: null, to: null });
});
it('can draw its line with keys alone, and shows the rock that it is aimed at under its own panel', () => {
  const session = aiming();
  expect([session.view, session.colony.owner]).toEqual(['barrage', 'kryll']);
  fireEvent.click(screen.getByRole('button', { name: 'Row 3' }));
  expect(session.looks.barrage.from).not.toBeNull();
  expect(barrageView.hint?.(session)).not.toContain('Drag');
});
it('says to wait when there is too little left of the Annex, and what the wait is good for', () => {
  const session = aiming(), { state } = session, annex = state.rocks.find(({ owner }) => owner !== 'us');
  state.barrage.sent = 0;
  expect(barrageView.hint?.(session)).toContain('Each launch weakens it');
  annex?.buildings.splice(5);
  expect(barrageView.hint?.(session)).toBe('Only 5 left standing. Wait, and they will build more.');
});
it('names the great shield of the Annex as it always has, when it stops everything', () => {
  const session = aiming(), { state } = session;
  Object.assign(state.barrage, { sent: 1, stock: { ...state.barrage.stock, blast: 1 } });
  cleanup();
  session.looks.barrage = { ...session.looks.barrage, from: { x: -60, y: 0 }, to: { x: 60, y: 0 } };
  render(<barrageView.Panel session={session} />);
  expect(screen.getByTestId('launch').textContent).toContain('All stopped by the great shield');
});
it('aims at the court alone while it is being stormed, and at Vex’s own rock until then', async () => {
  await loadTale();
  const state = newGame('5b', 4, { ...PLAIN, tale: NEW_TALE }), others = (): number => { const { container, unmount } = render(<barrageView.Panel session={session} />), n = container.querySelectorAll('.other').length; unmount(); return n; };
  state.rocks[0].buildings.push({ ...newBuilding(900, 'silo', 0, 1e6), on: true });
  state.barrage.stock.blast = 4;
  const session = new Session(state, [], true);
  session.view = 'barrage';
  expect(others()).toBe(1);
  Object.assign(state.storm, { phase: 'guard', how: 'stormed' });
  expect(others()).toBe(0);
  render(<barrageView.Panel session={session} />);
  expect(session.colony.rock).toBe(state.storm.rock);
});
