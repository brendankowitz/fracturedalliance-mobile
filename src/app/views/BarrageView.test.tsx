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
it('asks again when the line is drawn anew after the first tap', () => {
  const session = aiming();
  cleanup();
  const { rerender } = render(<barrageView.Panel session={session} />), show = (): void => { rerender(<barrageView.Panel session={session} />); }, row = (n: number): void => { fireEvent.click(screen.getByRole('button', { name: `Row ${n}` })); show(); };
  row(3);
  fireEvent.click(screen.getByTestId('launch'));
  expect(screen.getByTestId('launch').textContent).toMatch(/^Sure\?/);
  row(2);
  expect(screen.getByTestId('launch').textContent).toMatch(/^Launch/);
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
it('aims at the court only while storming is offered, at Vex’s own rock only until we have asked or stormed, and says so when nothing is left', async () => {
  await loadTale();
  const at = { shut: ['home'], choice: ['home', 'court'], asked: [], guard: ['court'], open: [] } as const;
  for (const [phase, how] of [['shut', null], ['choice', null], ['asked', 'asked'], ['open', 'asked'], ['guard', 'stormed'], ['open', 'stormed']] as const) {
    const state = newGame('5b', 4, { ...PLAIN, tale: NEW_TALE }), session = new Session(state, [], true);
    state.rocks[0].buildings.push({ ...newBuilding(900, 'silo', 0, 1e6), on: true });
    state.barrage.stock.blast = 4;
    Object.assign(state.storm, { phase, how });
    session.view = 'barrage';
    const { container, unmount } = render(<barrageView.Panel session={session} />), names = { [state.barrage.annex ?? NaN]: 'home', [state.storm.rock ?? NaN]: 'court' }, seen: (string | undefined)[] = [];
    for (let n = 0; n < at[phase].length; n += 1) {
      seen.push(names[session.colony.rock]);
      const other = container.querySelector('.other');
      if (other !== null) fireEvent.click(other);
    }
    expect(seen, phase).toEqual(at[phase]);
    if (seen.length === 0) {
      expect(session.colony.owner).toBe('us');
      expect(screen.getByTestId('aim')).toHaveProperty('disabled', true);
      expect(barrageView.hint?.(session)).toBe(phase === 'asked' ? 'Nothing to aim at. We have asked, and they will see us.' : 'Nothing to aim at. The door is open.');
    }
    unmount();
  }
});
