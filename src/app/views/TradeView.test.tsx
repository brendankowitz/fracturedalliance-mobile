import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { DAY, HAULER, LOAN, TANK } from '@game/content';
import { newGame } from '@game/newGame';
import { Session } from '../Session';
import { useSession } from '../components/Play';
import { tradeView } from './TradeView';

function Panel({ session }: { readonly session: Session }): ReactElement { useSession(session); return <tradeView.Panel session={session} />; }
/** The hauler has just docked, and nobody is calling. */
function trading(credits: number): Session {
  const state = newGame('1', 26);
  state.tick = (HAULER.first - 1) * DAY + 10;
  state.credits = credits;
  const session = new Session(state, ['hello', 'hauler', 'grow', 'picture'], false);
  render(<Panel session={session} />);
  return session;
}
let now = 0;
beforeEach(() => { vi.spyOn(performance, 'now').mockImplementation(() => now); });
afterEach(() => { vi.restoreAllMocks(); });
/** A tap, by default a calm second after the last one. */
const press = (name: RegExp, after = 1000): void => { now += after; fireEvent.click(screen.getByRole('button', { name })); };

it.each([['Air', 'air'], ['Water', 'water']] as const)('hires the %s tank on the second tap, and says first what it costs and does', (name, of) => {
  const { state } = trading(500);
  press(new RegExp(`${name} tank`));
  expect(state.credits).toBe(500);
  const sure = screen.getByRole('button', { name: new RegExp(`Pay ${TANK.cost} cr`) });
  expect(sure.textContent).toContain(`${name} for ${TANK.people} people, ${TANK.days} days`);
  press(/^Pay/);
  expect(state.credits).toBe(500 - TANK.cost);
  expect(state.rocks[0].tanks[of]).toBeGreaterThan(state.tick);
  screen.getByRole('button', { name: new RegExp(`${name} tank`) });
});

it('borrows on the second tap', () => {
  const { state } = trading(20);
  press(/^Borrow/);
  expect(state.loan.taken).toBe(false);
  press(new RegExp(`next ${LOAN.crates} crates`));
  expect(state.loan).toEqual({ taken: true, owed: LOAN.crates });
});

it('takes a fast double tap for one tap', () => {
  const { state } = trading(80);
  press(/Air tank/);
  press(/^Pay/, 120);
  press(/^Pay/, 120);
  expect(state.credits).toBe(80);
  press(/^Borrow/);
  press(/^Really borrow/, 299);
  expect(state.loan.taken).toBe(false);
  press(/^Really borrow/, 1);
  expect(state.loan.taken).toBe(true);
});

it('asks one question at a time, and forgets it when the hauler leaves', () => {
  const session = trading(500);
  press(/Air tank/);
  press(/Water tank/);
  expect(screen.getAllByRole('button', { name: /^Pay/ })).toHaveLength(1);
  act(() => { session.state.tick += HAULER.stays * DAY; session.changed(); });
  expect(screen.queryByRole('button', { name: /^Pay/ })).toBeNull();
  act(() => { session.state.tick += (HAULER.every - HAULER.stays) * DAY; session.changed(); });
  expect(screen.queryByRole('button', { name: /^Pay/ })).toBeNull();
});
