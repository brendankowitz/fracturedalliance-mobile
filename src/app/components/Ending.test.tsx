import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { newGame } from '@game/newGame';
import { isTurret } from '@game/turrets';
import { newCharter, newProfile, type Profile } from '@progress/profile';
import type { EndingId } from '../../story/endings';
import { Game } from '../Game';
import { Session } from '../Session';
import { loadTale } from '../story/told';
import { CaptainScreen } from './Captains';
import { DoorSheet } from './Door';
import { FinaleScreen } from './Ending';

vi.stubGlobal('matchMedia', () => new EventTarget());
vi.stubGlobal('ResizeObserver', class { observe = vi.fn(); disconnect = vi.fn(); });
afterEach(cleanup);
beforeAll(loadTale);

it.each([[0, 'No engine runs, but from here we fall in by ourselves.'], [1, 'An engine gets us there sooner, but from here we would fall in without one.']])('says that the courthouse can be rammed with %i engines', (engines, said) => {
  const state = newGame('7', 3), session = new Session(state, [], false), [anvil] = state.rocks;
  anvil.buildings = [...anvil.buildings.filter(({ kind }) => kind !== 'engine'), ...anvil.buildings.slice(0, engines).map((building) => ({ ...building, kind: 'engine' as const, on: true }))];
  state.court.phase = 'door';
  session.read();
  render(<DoorSheet session={session} />);
  expect(screen.getByTestId('way-ram').textContent).toContain(said);
});

/** All that is said before the light goes out. */
function heard(ending: EndingId): string {
  const game = new Game({ read: () => JSON.stringify({ ...newProfile(3), ending }), write: () => undefined }), { container, unmount } = render(<FinaleScreen game={game} />);
  let all = '';
  while (screen.queryByTestId('the-end') === null) { all += container.textContent; fireEvent.click(screen.getByTestId('next')); }
  unmount();
  return all;
}
it('closes each ending with what the crew feels after that one', () => {
  expect(heard('tell')).toContain('making pancakes');
  expect(heard('ram')).toContain('the good saucepan');
  expect(heard('sell')).toContain('now that we can have anything');
  for (const ending of ['ram', 'sell'] as const) expect(heard(ending)).not.toContain('pancakes');
});

/** After a ram, with the captains to choose from. */
function choosing(ending: EndingId): Game {
  const game = new Game({ read: () => JSON.stringify({ ...newProfile(3), captain: 'union', contract: '7', path: ['1', '2', '3a', '4', '5a', '6', '7'], attempts: 7, ending, rock: 'Teapot' }), write: () => undefined });
  game.offerCharter(5);
  return game;
}
it('asks for the name of the next rock wherever a charter begins after a ram, and only once', () => {
  const game = choosing('ram'), { unmount } = render(<CaptainScreen game={game} />), box = screen.getByRole<HTMLInputElement>('textbox', { name: /What is it called/ });
  expect(box.value).toBe('Teapot');
  fireEvent.change(box, { target: { value: 'Kettle' } });
  // A charter that has ended is not worth a question.
  fireEvent.click(screen.getByTestId('sign'));
  expect(game.profile).toMatchObject({ charter: 2, ending: null, tale: { kept: [] }, rock: 'Kettle' });
  unmount();
  const named = choosing('ram');
  named.callRock('Marlow');
  render(<CaptainScreen game={named} />);
  expect(screen.queryByRole('textbox')).toBeNull();
});
it('names no rock and signs nobody on over a charter that has begun in another tab', () => {
  const ended: Profile = { ...newProfile(3), captain: 'union', contract: '7', path: ['1', '2', '3a', '4', '5a', '6', '7'], attempts: 7, ending: 'ram', rock: 'Teapot' };
  for (const at of ['captain', 'finale'] as const) {
    let text = JSON.stringify(ended);
    const game = new Game({ read: () => text, write: (now) => { text = now; } }), theirs = JSON.stringify({ ...newCharter(ended, 9, 'smuggler'), rock: 'Kettle' });
    if (at === 'captain') game.offerCharter(5); else game.play();
    const { unmount } = render(at === 'captain' ? <CaptainScreen game={game} /> : <FinaleScreen game={game} />);
    if (at === 'finale') while (screen.queryByTestId('new-charter') === null) fireEvent.click(screen.getByTestId('next'));
    text = theirs;
    fireEvent.click(screen.getByTestId(at === 'captain' ? 'sign' : 'new-charter'));
    expect(game.screen, at).toBe('title');
    expect(JSON.parse(text), at).toEqual(JSON.parse(theirs));
    unmount();
  }
});
it('leaves the name alone after an ending that the rock came through', () => {
  render(<CaptainScreen game={choosing('tell')} />);
  expect(screen.queryByRole('textbox')).toBeNull();
});

it.each([[0, 2, 'amber', '2 twin turrets'], [0, 3, 'green', '3 twin turrets'], [3, 1, 'amber', '3 pop guns and 1 twin turret'], [4, 1, 'green', '4 pop guns and 1 twin turret'], [6, 0, 'green', '6 pop guns'], [0, 0, 'amber', 'no turrets']])('says that selling it cannot be taken back, and with %i pop guns and %i twins that it looks %s', (pops, twins, colour, said) => {
  const state = newGame('7', 3), session = new Session(state, [], false), [anvil] = state.rocks, [first] = anvil.buildings;
  if (first === undefined) throw new Error('Nothing stands there');
  anvil.buildings = [...anvil.buildings.filter((b) => !isTurret(b)), { ...first, kind: 'engine', on: true }, ...Array.from({ length: pops + twins }, (_, n) => ({ ...first, kind: n < pops ? 'popgun' as const : 'turret' as const, on: true }))];
  state.court.phase = 'door';
  session.read();
  render(<DoorSheet session={session} />);
  const line = screen.getByText(/A flight across the map/);
  expect(line.textContent).toContain('no turning back');
  expect(line.textContent).toContain(`We have ${said}.`);
  expect(line.className).toBe(colour);
});
