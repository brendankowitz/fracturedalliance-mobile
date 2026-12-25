import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { ContractId } from '@game/contracts';
import { fits } from '@game/colony';
import { newGame } from '@game/newGame';
import { launch } from '@game/raid';
import { newProfile } from '@progress/profile';
import { Game } from '../Game';
import { Session } from '../Session';
import { ANVIL, rockName } from '../rockName';
import type { Call } from '../story';
import { Play } from './Play';

vi.stubGlobal('matchMedia', () => new EventTarget());
vi.stubGlobal('ResizeObserver', class { observe = vi.fn(); disconnect = vi.fn(); });
let now = 0;
beforeEach(() => { vi.spyOn(performance, 'now').mockImplementation(() => now); });
afterEach(() => { vi.restoreAllMocks(); });
const press = (name: RegExp, after = 1000): void => { now += after; fireEvent.click(screen.getByRole('button', { name })); };

function playing(contract: ContractId, call: Call | null = null): Session {
  const game = new Game({ read: () => JSON.stringify(newProfile(3)), write: () => undefined });
  const session = new Session(newGame(contract, 4), ['hello', 'notice'], false);
  session.call = call;
  render(<Play game={game} session={session} />);
  return session;
}
const buttons = (): (string | null)[] => within(screen.getByRole('navigation')).getAllByRole('button').map((button) => button.textContent);

it('shows the views that a contract opens, and no others', () => {
  playing('1');
  expect(buttons()).toEqual(['Rock', 'Trade', 'Pause', 'Fast']);
});
it('has the alert in reach where there are raids', () => {
  playing('2');
  expect(buttons()).toEqual(['Rock', 'Trade', 'Pause', 'Fast', 'Alert']);
});
it('gives the clock its own row when there are more views than two', () => {
  playing('5a');
  expect(buttons()).toEqual(['Scan', 'Rock', 'Fleet', 'Trade', 'Comms']);
  screen.getByRole('button', { name: 'Pause' });
});

it.each(['Anvil II', '$&'])('calls the rock by its name once in the note: %s', (name) => {
  const session = playing('1');
  rockName.is = name;
  try {
    act(() => { session.say('The hauler is at Anvil.'); session.changed(); });
    expect(screen.getByTestId('note').textContent).toBe(`The hauler is at ${name}.`);
  } finally { rockName.is = ANVIL; }
});

it('tells whoever picks a building where it goes, and what matters next once it only stays in hand', () => {
  const session = playing('1'), { state } = session, [anvil] = state.rocks, said = (): string | null => screen.getByTestId('note').textContent;
  const put = (kind: 'mine' | 'solar'): void => {
    act(() => { session.looks.board = { kind, cell: anvil.site.seams.findIndex((_, cell) => fits(state, anvil, kind, cell)) }; session.changed(); });
    press(/^Build for/);
  };
  state.credits = 5000;
  press(/^Mine/);
  expect(said()).toBe('Tap a lit spot.');
  put('mine');
  // Another one can go up at once.
  expect(session.looks.board).toMatchObject({ kind: 'mine', cell: null });
  expect(said()).toBe('You could run another mine.');
  // Picked again, and then let go of.
  press(/^Mine/);
  expect(said()).toBe('Tap a lit spot.');
  press(/^Mine/);
  expect(session.looks.board.kind).toBeNull();
  // The power is all taken now, so it does not stay in hand.
  put('mine');
  expect(session.looks.board.kind).toBeNull();
  expect(said()).toBe('More power would run another mine. Add solar.');
});
it('says what to do while the game is paused, too', () => {
  const session = playing('1');
  press(/^Pause/);
  expect(screen.getByTestId('note').textContent).toBe('Paused. Pick Mine, then tap a glowing seam.');
  expect(session.speed).toBe(0);
});
it('lets nothing in hand hide a raid', () => {
  const session = playing('2'), { state } = session;
  press(/^Pop gun/);
  act(() => { launch(state, state.rocks[0], { who: 'kryll', ships: 1, volleys: 1 }, []); session.changed(); });
  expect(screen.getByTestId('note').textContent).toMatch(/raiders!/);
});

const demand: Call = {
  id: 'demand', who: 'odo', lines: ['Friend!'],
  replies: [
    { text: 'Pay up', likely: 'Costs 200 credits.', cost: [{ credits: -200 }], then: [{ type: 'alert', rock: 0 }] },
    { text: 'Pay more', cost: [{ credits: -5000 }], then: [] },
    { text: 'No', then: [] },
  ],
};
it('spends money on the second tap of a reply, and never on a fast one', () => {
  const session = playing('2', demand), { state } = session, before = state.credits;
  expect(screen.getByRole('button', { name: /Pay more/ }).hasAttribute('disabled')).toBe(true);
  press(/^Pay up/);
  expect([state.credits, session.call]).toEqual([before, demand]);
  press(/^Really\? Pay up/, 120);
  expect(state.credits).toBe(before);
  press(/^Really\? Pay up/);
  expect(state.credits).toBe(before - 200);
  expect(state.rocks[0].alert).toBe(true);
  expect(session.call).not.toBe(demand);
});
it('says what a reply is short of', () => {
  playing('2', demand);
  expect(screen.getByRole('button', { name: /Pay more/ }).textContent).toMatch(/Short [\d,]+ cr/);
  expect(screen.getByRole('button', { name: /^Pay up/ }).textContent).not.toContain('Short');
});
it('puts our own rock on alert while we look at somebody else\'s', () => {
  const session = playing('5a'), theirs = session.state.rocks.find(({ owner }) => owner !== 'us');
  if (theirs === undefined) throw new Error('Nobody to visit');
  act(() => { session.visit(theirs.rock); });
  press(/^Alert/);
  expect(theirs.alert).toBe(false);
  expect(session.state.rocks[0].alert).toBe(true);
  expect(document.querySelector('.alarm-glow')).not.toBeNull();
});
it('takes a reply that costs nothing at once', () => {
  const session = playing('2', demand);
  act(() => { press(/^No$/); });
  expect(session.heard).toContain('demand');
});
