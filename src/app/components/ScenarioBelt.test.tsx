import type { ReactElement } from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { DAY } from '@game/content';
import { newGame } from '@game/newGame';
import { stayCost } from '@game/owned';
import { scenarioSetup } from '@game/quick';
import { finished, type GameState } from '@game/state';
import { apply, step } from '@game/step';
import { staysFor, hauler } from '@game/trade';
import { taleFrom } from '@progress/address';
import type { Profile } from '@progress/profile';
import { Game } from '../Game';
import { Session } from '../Session';
import { loadTale } from '../story/told';
import { TELLS } from '../tells';
import { rockView } from '../views/RockView';
import { tradeView } from '../views/TradeView';
import { ArchiveScreen } from './Archive';
import { BeltLobby, BeltOver } from './Belt';
import { EndedScreen } from './Ended';
import { Header } from './Header';
import { useSession } from './Play';

vi.stubGlobal('matchMedia', () => new EventTarget());
vi.stubGlobal('ResizeObserver', class { observe = vi.fn(); disconnect = vi.fn(); });
beforeAll(loadTale);
let now = 0;
beforeEach(() => { vi.spyOn(performance, 'now').mockImplementation(() => now); });
afterEach(() => { vi.restoreAllMocks(); });
const press = (name: RegExp | string): void => { now += 1000; fireEvent.click(screen.getByRole('button', { name })); };

const profileWith = (change: Partial<Profile>): Profile => ({ ...taleFrom(new URLSearchParams('tale=3a'), 5), ...change });
function playing(profile: Profile): Game { let text = JSON.stringify(profile); return new Game({ read: () => text, write: (next) => { text = next; } }); }
/** The first visit, with both calls answered. */
function begun(scenario: 'patches' | 'owned'): GameState {
  const state = newGame('2', 5, scenarioSetup(scenario), 'quick');
  for (let n = 0; n < 2; n += 1) apply(state, { type: 'answered' });
  while (!hauler(state).docked) step(state);
  return state;
}
const says = (state: GameState): string | null => { for (const { urgent } of TELLS) { const line = urgent?.(state, state.rocks[0]); if (typeof line === 'string') return line; } return null; };

it('is only offered once its own ending was seen', () => {
  const none = render(<BeltLobby game={playing(profileWith({}))} />);
  expect(screen.queryByRole('button', { name: 'Any belt' })).toBeNull();
  none.unmount();
  render(<BeltLobby game={playing(profileWith({ unlocks: ['end-choice'] }))} />);
  screen.getByRole('button', { name: 'In patches' });
  expect(screen.queryByRole('button', { name: 'All yours' })).toBeNull();
});
it('says what is different, keeps a score of its own, and asks before it throws another belt away', () => {
  const game = playing(profileWith({ unlocks: ['end-choice', 'end-force'], quickBest: { patches: 2011, owned: 1 }, quickRun: begun('owned') }));
  game.offerBelt();
  const { rerender } = render(<BeltLobby game={game} />);
  expect(game.scenario).toBe('owned');
  screen.getByText('Best: 1 hauler seen off');
  screen.getByTestId('belt-on');
  press('In patches');
  rerender(<BeltLobby game={game} />);
  screen.getByText('Best: 2 suppers, 11 ships filled');
  screen.getByText(/two ships at a time each want an ore of their own/);
  now += 1000; fireEvent.click(screen.getByTestId('belt-start'));
  expect(screen.getByTestId('belt-start').textContent).toContain('All yours ends here');
  expect(game.profile.quickRun?.quick.scenario).toBe('owned');
  now += 1000; fireEvent.click(screen.getByTestId('belt-start'));
  expect([game.screen, game.session?.state.quick.scenario]).toEqual(['play', 'patches']);
  act(() => { game.giveUp(); });
});
it('shows both orders at all times, with whose they are, the ore and the days, and who comes for the last time', () => {
  const state = begun('patches'), [first, second] = state.patches.orders;
  if (first?.who == null || second?.who == null) throw new Error('Two ships were to come');
  const session = new Session(state, [], false), { rerender } = render(<Header session={session} />);
  const tag = screen.getByTestId(`order-${first.who}`);
  expect(tag.getAttribute('aria-label')).toMatch(new RegExp(`0 of ${first.crates} .* aboard, \\d days left$`));
  expect(within(tag).getByText(`0/${first.crates}`)).toBeTruthy();
  state.patches.short[first.who] = 1;
  rerender(<Header session={session} />);
  expect(screen.getByTestId(`order-${first.who}`).textContent).toContain('Last time');
  expect(screen.getByTestId(`order-${second.who}`).textContent).not.toContain('Last time');
});
it('says when a full ship can be had, and what happens if not, and never speaks of the hauler of other belts', () => {
  const state = begun('patches'), [first, second] = state.patches.orders;
  if (first?.who == null || second === undefined) throw new Error('Two ships were to come');
  for (const { ore } of [first, second]) state.rocks[0].stores[ore] = 0;
  state.patches.short[first.who] = 1;
  while (staysFor(state) > DAY) { step(state); for (const { ore } of [first, second]) state.rocks[0].stores[ore] = 0; }
  expect(says(state)).toMatch(/^The .* want \d+ .* in 1 day, or they stay at home\.$/);
  state.rocks[0].stores[first.ore] = first.crates;
  expect(says(state)).toMatch(/^You have the .*: open Trade\.$/);
});
it('fills a ship from Trade', () => {
  const state = begun('patches'), [first] = state.patches.orders;
  if (first === undefined) throw new Error('Nobody came');
  state.rocks[0].stores[first.ore] = first.crates;
  render(<tradeView.Panel session={new Session(state, [], false)} />);
  press(new RegExp(`: ${first.crates} ${first.ore}`));
  expect([first.aboard, state.rocks[0].stores[first.ore]]).toEqual([first.crates, 0]);
});
it('says who leaves with the next hauler and what it costs to keep them, and takes the money on the second tap', () => {
  const state = begun('owned'), session = new Session(state, [], false), cost = stayCost(state);
  function Both(): ReactElement { useSession(session); return <><Header session={session} /><tradeView.Panel session={session} /></>; }
  render(<Both />);
  expect(document.body.textContent).toMatch(new RegExp(`leaves? with it, or ${cost} cr`));
  const { credits } = state;
  press(/who want/);
  expect(state.credits).toBe(credits);
  press(/^Really pay/);
  expect([state.credits, state.owned.paid]).toEqual([credits - cost, true]);
});
it('shuts a building and opens it again, for nothing', () => {
  const state = begun('owned'), session = new Session(state, [], false), mine = state.rocks[0].buildings.find((b) => b.kind === 'mine' && finished(b));
  if (mine === undefined) throw new Error('No mine');
  function Rock(): ReactElement { useSession(session); return <rockView.Panel session={session} />; }
  render(<Rock />);
  act(() => { session.looks.board = { kind: null, cell: mine.cell }; session.setSpeed(0); });
  press(/^Shut it/);
  expect(mine.shut).toBe(true);
  const { credits } = state;
  press(/^Open it/);
  expect([mine.shut ?? false, state.credits]).toEqual([false, credits]);
});
it('ends with the score in words, and keeps it', () => {
  const game = playing(profileWith({ unlocks: ['end-force'], quickRun: begun('owned') }));
  game.offerBelt();
  game.carryOnBelt();
  act(() => { game.giveUp(); });
  render(<BeltOver game={game} />);
  screen.getByText('You closed this belt yourself.');
  expect(game.profile.quickBest['owned']).toBe(0);
});
it('after the last contract leads to a new charter, the belt it has opened, and the archive', () => {
  // As it is once that contract is let into the charts.
  const game = playing(profileWith({ unlocks: ['end-choice'] }));
  game.profile = { ...game.profile, ended: 'choice' };
  const { unmount } = render(<EndedScreen game={game} />);
  screen.getByText('Concord in patches');
  screen.getByText('There was something else that you could have done at the harbour gate.');
  expect(document.body.textContent).not.toContain('Concord whole');
  fireEvent.click(screen.getByTestId('belt-after'));
  expect([game.screen, game.scenario]).toEqual(['belt', 'patches']);
  unmount();
  render(<ArchiveScreen game={game} />);
  press('Endings');
  screen.getByText('Concord in patches');
  screen.getByText('Not seen yet');
  expect(document.body.textContent).not.toContain('Concord whole');
});
it('has no shelf for endings in the archive before one was seen', () => {
  render(<ArchiveScreen game={playing(profileWith({}))} />);
  expect(screen.queryByRole('button', { name: 'Endings' })).toBeNull();
});
