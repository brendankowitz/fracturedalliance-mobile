import type { ReactElement } from 'react';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { DAY, ORES } from '@game/content';
import { newGame } from '@game/newGame';
import { crewOf, stayCost } from '@game/owned';
import { payOf } from '@game/patches';
import { scenarioSetup } from '@game/quick';
import { finished, type GameState } from '@game/state';
import { apply, step } from '@game/step';
import { NEW_TALE } from '@game/tale';
import { staysFor, hauler } from '@game/trade';
import { taleFrom } from '@progress/address';
import { newCharter, type Profile } from '@progress/profile';
import { Game } from '../Game';
import { Session } from '../Session';
import { NO_CHARTER } from '../story/call';
import { quickCall } from '../story/quick';
import { loadTale } from '../story/told';
import { TELLS } from '../tells';
import { ownedTells } from '../tells/owned';
import { patchesTells } from '../tells/patches';
import { rockView } from '../views/RockView';
import { tradeView } from '../views/TradeView';
import { ArchiveScreen } from './Archive';
import { BeltLobby, BeltOver } from './Belt';
import { EndedScreen } from './Ended';
import { Header } from './Header';
import { MoneySheet } from './Money';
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
/** The first visit, with the call answered. */
function begun(scenario: 'patches' | 'owned'): GameState {
  const state = newGame('2', 5, scenarioSetup(scenario), 'quick');
  apply(state, { type: 'answered' });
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
  screen.getByText(/Two ships at a time each want their own ore/);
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
  expect(document.body.textContent).toMatch(new RegExp(`leaves?With the \\w+, or pay ${cost} cr`));
  const { credits } = state;
  press(/to stay/);
  expect(state.credits).toBe(credits);
  press(/^Pay \d+\?/);
  expect([state.credits, state.owned.answer]).toEqual([credits - cost, 'paid']);
});
it('closes the building of whoever has had enough, on the second tap, and says so in Trade and on the rock', () => {
  const state = begun('owned'), session = new Session(state, [], false), crew = crewOf(state);
  if (crew === undefined) throw new Error('Nobody works');
  function Both(): ReactElement { useSession(session); return <><tradeView.Panel session={session} /><rockView.Panel session={session} /></>; }
  render(<Both />);
  act(() => { session.looks.board = { kind: null, cell: crew.cell }; session.setSpeed(0); });
  screen.getByText(/^Its crew has had enough, and leaves with this hauler\./);
  press(/^Close the .* for good/);
  expect(state.owned.answer).toBeNull();
  press(/^Really close the/);
  expect(state.owned.answer).toBe('closed');
  screen.getByText('It is closed');
  screen.getByText(/^Closed for good\. Scrap it/);
  expect(screen.queryByTestId('shut')).toBeNull();
});
it('forgets the open question when the hauler has gone, or when it is about somebody else', () => {
  const state = begun('owned'), session = new Session(state, [], false), { owned } = state, works = state.rocks[0].buildings.filter(({ kind, on }) => on && (kind === 'mine' || kind === 'turret' || kind === 'canteen'));
  state.credits = 90_000;
  function Panel(): ReactElement { useSession(session); return <tradeView.Panel session={session} />; }
  render(<Panel />);
  for (const [tap, change] of [[/to stay/, () => { owned.seen += 1; }], [/^Close the .* for good/, () => { owned.crew = works.find(({ id, kind }) => id !== owned.crew && kind !== crewOf(state)?.kind)?.id ?? null; }]] as const) {
    press(tap);
    screen.getByRole('button', { name: /^(Pay \d+\?|Really close)/ });
    const { credits } = state;
    act(() => { change(); session.changed(); });
    expect(screen.queryByRole('button', { name: /^(Pay \d+\?|Really close)/ })).toBeNull();
    press(tap);
    expect([owned.answer, state.credits]).toEqual([null, credits]);
    press(/^(Pay \d+\?|Really close)/);
    expect(owned.answer).not.toBeNull();
    act(() => { owned.answer = null; session.changed(); });
  }
});
it('sends people to the light once there are enough without work', () => {
  const state = begun('owned'), session = new Session(state, [], false), [anvil] = state.rocks;
  state.owned.light = { is: 'people', needs: 3, brings: 5, back: null };
  anvil.people = 0;
  function Trade(): ReactElement { useSession(session); return <tradeView.Panel session={session} />; }
  render(<Trade />);
  expect(screen.getByTestId('look')).toHaveProperty('disabled', true);
  act(() => { anvil.people = 40; session.setSpeed(0); });
  press(/^Send 3 to the light/);
  expect(anvil.people).toBe(37);
  screen.getByText('3 have gone to look');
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
it('counts whoever goes for want of water too, and lets exactly so many go', () => {
  const state = begun('owned'), [anvil] = state.rocks;
  for (const b of anvil.buildings.filter(({ kind }) => kind === 'water')) apply(state, { type: 'shut', rock: 0, cell: b.cell });
  state.raid.coming = [];
  while (staysFor(state) > 2) step(state);
  anvil.short = 60 * DAY;
  render(<Header session={new Session(state, [], false)} />);
  const text = screen.getByTestId('leavers').textContent, { people } = anvil;
  expect(text).toMatch(/ lacks? water/);
  expect(says(state)).toMatch(/^\d+ leaves? in 1 day: not enough water\.$/);
  while (hauler(state).docked) step(state);
  expect(text).toContain(`${people - anvil.people} leave`);
});
it('names no price while everybody is away at the light, and says which hauler brings them back', () => {
  const state = begun('owned');
  state.rocks[0].people = 0;
  Object.assign(state.owned, { light: { is: 'people', needs: 3, brings: 5, back: state.owned.seen + 1 } });
  const both = (): ReactElement => { const session = new Session(state, [], false); return <><Header session={session} /><tradeView.Panel session={session} /></>; };
  const shown = render(both());
  expect(screen.getByTestId('leavers').textContent).toBe('Nobody leavesEverybody is at the light');
  expect(screen.queryByTestId('keep')).toBeNull();
  expect(screen.getByTestId('look').textContent).toContain('Back after this hauler');
  shown.unmount();
  state.rocks[0].people = 5;
  while (hauler(state).docked) step(state);
  Object.assign(state.owned, { light: { is: 'people', needs: 3, brings: 5, back: state.owned.seen + 1 } });
  render(both());
  expect(screen.getByTestId('look').textContent).toContain('Back after the next hauler');
});
it('says that people are free only when somebody worked there', () => {
  const state = begun('owned'), [anvil] = state.rocks, says = (kind: 'mine' | 'solar'): string | null | undefined => {
    const b = anvil.buildings.find((other) => other.kind === kind && other.on), [event] = b === undefined ? [] : apply(state, { type: 'shut', rock: 0, cell: b.cell });
    return event?.type === 'shut' ? ownedTells.notes?.shut?.(event, state) : undefined;
  };
  expect([says('mine'), says('solar')]).toEqual(['Shut. Its people are free for other work, and it costs nothing.', 'Shut. It costs nothing.']);
});
it.each(['patches', 'owned'] as const)('rings once as %s begins, and not always with the same voice', (scenario) => {
  const heard = [4, 5].map((seed) => {
    const state = newGame('2', seed, scenarioSetup(scenario), 'quick'), call = quickCall(state, NO_CHARTER);
    apply(state, { type: 'answered' });
    for (let n = 0; n < 12 * DAY; n += 1) { step(state); expect(quickCall(state, NO_CHARTER)).toBeNull(); }
    return call?.id;
  });
  expect(heard).not.toContain(undefined);
  expect(new Set(heard).size).toBe(2);
});
it('brings what those write whom we forced, and lets those ring whom we asked, if it still knows', () => {
  const heard = (charter: object): string[] => [...new Set(Array.from({ length: 12 }, (_, seed) => { const call = quickCall(newGame('2', seed, scenarioSetup('owned'), 'quick'), { ...NO_CHARTER, ...charter }); return `${call?.who}: ${call?.lines[0]?.slice(0, 24)}`; }))].sort();
  const marlow = 'marlow: Good morning, Your Majes', vex = 'vex: Your permit to exist has', form = 'crew: There is a form from Vex', stone = 'crew: There is a stone from th', tale = { kept: [], burned: [], vex: 'asked', elder: 'asked' };
  expect(heard({ tale, ended: 'force' })).toEqual([marlow, vex]);
  expect(heard({ tale: { ...tale, vex: 'stormed' }, ended: 'force' })).toEqual([form, marlow]);
  expect(heard({ tale: { ...tale, elder: 'pushed' }, ended: 'force' })).toEqual([stone, marlow, vex]);
  // Another charter has begun since, or ended in the other way.
  for (const charter of [{}, { tale, ended: null }, { tale, ended: 'choice' }]) expect(heard(charter)).toEqual([form, stone, marlow]);
});
it('counts a building that was shut as spared, and asks for no other', () => {
  const state = begun('owned'), [anvil] = state.rocks, mine = anvil.buildings.find(({ kind }) => kind === 'mine');
  if (mine === undefined) throw new Error('No mine');
  while (staysFor(state) <= 2 * DAY) step(state);
  apply(state, { type: 'shut', rock: 0, cell: mine.cell });
  expect(says(state)).not.toMatch(/shut it/);
});
it('says which hauler goes without them, in the note and in Trade', () => {
  const docked = begun('owned'), between = begun('owned');
  while (hauler(between).docked) step(between);
  for (const [state, which] of [[docked, 'This hauler'], [between, 'The next hauler']] as const) {
    const session = new Session(state, [], false), { unmount } = render(<tradeView.Panel session={session} />);
    expect(TELLS.map(({ notes }) => notes?.peoplePaid?.({ type: 'peoplePaid' }, state)).find((line) => line !== undefined)).toContain(`${which} goes without them.`);
    apply(state, { type: 'keepPeople' });
    unmount();
    render(<tradeView.Panel session={session} />);
    expect(screen.getAllByTestId('keep').at(-1)?.textContent).toBe(`They stay${which} goes without them`);
    cleanup();
  }
});
it('behind the Credits box says what each ship pays, and never that people will come', () => {
  const state = begun('patches'), [first] = state.patches.orders, [anvil] = state.rocks;
  if (first === undefined) throw new Error('Nobody came');
  anvil.stores[first.ore] = first.crates;
  anvil.people = 30;
  render(<MoneySheet session={new Session(state, [], false)} />);
  expect(document.body.textContent).not.toMatch(/Ore in store|New people/);
  const { credits } = state, [pay] = payOf(state).ships;
  expect(document.body.textContent).toContain(`${first.crates} ${first.ore} to go, you have ${first.crates}`);
  apply(state, { type: 'fillShip', order: 0 });
  expect(state.credits - credits).toBeCloseTo(pay ?? NaN);
});
it('keeps back what is ordered when the rest is sold', () => {
  const state = begun('patches'), [first] = state.patches.orders, [anvil] = state.rocks;
  if (first === undefined) throw new Error('Nobody came');
  for (const ore of ORES) anvil.stores[ore] = 0;
  anvil.stores[first.ore] = first.crates + 4;
  render(<tradeView.Panel session={new Session(state, [], false)} />);
  press(/^Sell the rest/);
  expect(anvil.stores[first.ore]).toBe(first.crates);
});
it('says why the Hollum left credits, and what Odo can really sell', () => {
  const state = begun('patches'), { orders } = state.patches;
  const news = [{ who: 'hollum', what: 'help', help: { credits: 150 } }] as const;
  expect(TELLS.map(({ notes }) => notes?.shipsLeft?.({ type: 'shipsLeft', rock: 0, news }, state)).find((line) => line !== undefined)).toBe('The Hollum had no room for their people here, and left 150 credits.');
  for (const { ore } of orders) state.rocks[0].stores[ore] = 0;
  state.quick.stock = 50;
  expect(patchesTells.calm?.(state, state.rocks[0])).toMatch(/Odo sells what you lack\.$/);
  state.quick.stock = 5;
  expect(patchesTells.calm?.(state, state.rocks[0])).toMatch(/Odo has 5 crates to sell\.$/);
  state.quick.stock = 0;
  expect(patchesTells.calm?.(state, state.rocks[0])).toMatch(/^The ships are here for \d days?\.$/);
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
it.each([[{ vex: 'stormed', elder: 'pushed' }, false], [{ vex: 'asked', elder: 'pushed' }, true], [{ vex: 'stormed', elder: 'asked' }, true]] as const)('speaks of a choice at the gate only to whoever had one there: %o', (settled, open) => {
  const game = playing(profileWith({ unlocks: ['end-force'], path: ['1', '2', '3a', '4', '5a', '6', '7'], contract: '7', ended: 'force', tale: { ...NEW_TALE, ...settled } })), atTheGate = 'There was something else that you could have done at the harbour gate.', before = 'It might have ended another way, long before the harbour gate.';
  const { unmount } = render(<EndedScreen game={game} />);
  expect([screen.queryByText(atTheGate) !== null, screen.queryByText(before) !== null]).toEqual([open, !open]);
  unmount();
  // The archive still says so once a new charter has begun, in which nobody has been asked or pushed yet.
  for (const profile of [game.profile, newCharter(game.profile, 9, 'union')]) {
    game.profile = profile;
    const archive = render(<ArchiveScreen game={game} />);
    press('Endings');
    expect([screen.queryByText(atTheGate) !== null, screen.queryByText(before) !== null]).toEqual([open, !open]);
    archive.unmount();
  }
});
it('has no shelf for endings in the archive before one was seen', () => {
  render(<ArchiveScreen game={playing(profileWith({}))} />);
  expect(screen.queryByRole('button', { name: 'Endings' })).toBeNull();
});
