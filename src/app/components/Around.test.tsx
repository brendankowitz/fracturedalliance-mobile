/** The screens around a contract: what they ask before they take something away, and what they tell of it. */
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { newGame } from '@game/newGame';
import { setupOf } from '@game/quick';
import { PLAIN } from '@game/rules';
import { captainsFor, newProfile, type Profile } from '@progress/profile';
import { Game } from '../Game';
import { giftCard } from '../names';
import { Session } from '../Session';
import { BeltLobby, BeltOver } from './Belt';
import { CaptainScreen } from './Captains';
import { MenuSheet } from './Screens';

/** Contract 4 cannot be played yet, but the way there is on the screen as soon as it can. */
vi.mock('@progress/profile', async (original) => ({ ...await original<typeof import('@progress/profile')>(), canSkipAhead: () => true }));
vi.stubGlobal('matchMedia', () => new EventTarget());
vi.stubGlobal('ResizeObserver', class { observe = vi.fn(); disconnect = vi.fn(); });
beforeEach(() => { vi.useFakeTimers({ toFake: ['performance'] }); });
afterEach(() => { vi.useRealTimers(); });

const gameWith = (change: Partial<Profile>): Game => { const game = new Game({ read: () => null, write: () => undefined }); game.profile = { ...newProfile(3), flown: true, ...change }; return game; };
/** A second tap that comes at once is only a slip. */
const tapAgain = (name: RegExp): void => { vi.advanceTimersByTime(400); fireEvent.click(screen.getByRole('button', { name })); };

it('asks before a charter that could still be won is ended, by either of the two ways', () => {
  for (const name of [/^Sign on/, /^Start at contract 4/]) {
    const game = gameWith({ contract: '2', path: ['1'], plates: [1, 2, 3, 4] }), begin = vi.spyOn(game, 'startCharter').mockReturnValue();
    game.offer = 3;
    const { unmount } = render(<CaptainScreen game={game} />);
    fireEvent.click(screen.getByRole('button', { name }));
    expect(begin).not.toHaveBeenCalled();
    tapAgain(/End the charter you are in/);
    expect(begin).toHaveBeenCalledWith(captainsFor(3)[0], name.source.includes('Start'));
    unmount();
  }
});

it('says from when a flaw matters, and does not show it in red before that', () => {
  const seed = Array.from({ length: 50 }, (_, n) => n).find((n) => captainsFor(n)[0] === 'smuggler') ?? 0, game = gameWith({});
  game.offer = seed;
  render(<CaptainScreen game={game} />);
  expect(screen.getByText('From contract 4: Vex starts at trust 0.').className).toBe('faint');
});

it('asks before another belt is thrown away, and only then', () => {
  const quickRun = newGame('2', 77, setupOf(77), 'quick'), game = gameWith({ quickRun }), begin = vi.spyOn(game, 'startBelt').mockReturnValue();
  game.offer = 78;
  const { unmount } = render(<BeltLobby game={game} />);
  fireEvent.click(screen.getByTestId('belt-start'));
  expect(begin).not.toHaveBeenCalled();
  tapAgain(/Throw the other belt away/);
  expect(begin).toHaveBeenCalledTimes(1);
  unmount();
  game.profile = { ...game.profile, quickRun: null };
  render(<BeltLobby game={game} />);
  fireEvent.click(screen.getByTestId('belt-start'));
  expect(begin).toHaveBeenCalledTimes(2);
});

it('says why a belt is over', () => {
  const why = (change: (state: ReturnType<typeof newGame>) => void): string => {
    const state = newGame('2', 77, setupOf(77), 'quick'), game = gameWith({});
    state.quick.hauler = 5;
    change(state);
    game.belt = { state, best: 0, day: null };
    const { container, unmount } = render(<BeltOver game={game} />), said = container.querySelector('.led.center')?.textContent ?? '';
    unmount();
    return said;
  };
  expect(why((state) => { state.quick.missed = 3; })).toContain('Hauler 4 left short');
  expect(why((state) => { state.rocks[0].buildings = []; })).toContain('Raiders destroyed the command building');
  expect(why(() => undefined)).toContain('closed this belt yourself');
});

it('the menu shows the captain, the sky and the blueprints held', () => {
  const state = newGame('2', 4, { ...PLAIN, captain: 'union', condition: 'dust' }), game = gameWith({ blueprints: ['salvage'] });
  render(<MenuSheet game={game} session={new Session(state, [], true)} />);
  for (const text of ['The union rep', 'Up to 9 people arrive at a time.', 'Red alert halves rent for 10 days.', 'Dust', 'Salvage rights.']) screen.getByText(text);
  fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
  screen.getByRole('switch', { name: /Sound/ });
});

it('salvage rights count on top of what a belt already gives', () => {
  expect(giftCard(newGame('2', 4, PLAIN, 'quick'), { type: 'blueprint', id: 'salvage' }).gain).toContain('3 more crates');
});
