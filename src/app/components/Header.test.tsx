import { act, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { expect, it } from 'vitest';
import { DAY } from '@game/content';
import { CONTRACTS } from '@game/contracts';
import { newGame } from '@game/newGame';
import { Session } from '../Session';
import { Header } from './Header';
import { useSession } from './Play';

function Shown({ session }: { readonly session: Session }): ReactElement { useSession(session); return <Header session={session} />; }

it('counts down to the next raid, in red when it is near', () => {
  const state = newGame('2', 4), day = CONTRACTS['2'].raids[0]?.day ?? 0, session = new Session(state, ['notice', 'guard'], false);
  render(<Shown session={session} />);
  expect(screen.getByTestId('raid').textContent).toBe(`Raid 1 in ${day - 1} days`);
  expect(screen.getByTestId('raid').classList).not.toContain('near');
  act(() => { state.tick = (day - 3) * DAY; session.changed(); });
  expect(screen.getByTestId('raid').textContent).toBe('Raid 1 in 2 days');
  expect(screen.getByTestId('raid').classList).toContain('near');
});
it('says nothing of raids in a contract that has none', () => {
  render(<Header session={new Session(newGame('1', 4), ['hello'], false)} />);
  expect(screen.queryByTestId('raid')).toBeNull();
});
