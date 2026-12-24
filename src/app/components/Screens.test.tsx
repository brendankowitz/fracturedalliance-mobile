import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { goalOf } from '@game/goal';
import { newGame } from '@game/newGame';
import { newProfile } from '@progress/profile';
import { Game } from '../Game';
import { offline } from '../offline';
import { lastWord } from '../story';
import { EndScreen, LostScreen, PlateScreen, Title } from './Screens';

vi.stubGlobal('matchMedia', () => new EventTarget());
const gameWith = (text: string): Game => new Game({ read: () => text, write: () => undefined });

it('names the contract that can be played again, and counts the ones still to come', () => {
  const game = gameWith(JSON.stringify(newProfile(3)));
  game.profile = { ...game.profile, contract: '2' };
  const { unmount } = render(<EndScreen game={game} />);
  screen.getByRole('button', { name: 'Play Company on a new rock' });
  screen.getByText(/^Five more contracts are/);
  unmount();
  game.profile = { ...game.profile, contract: '3a' };
  render(<EndScreen game={game} />);
  screen.getByRole('button', { name: 'Play Unclaimed on a new rock' });
  screen.getByText(/^Four more contracts are/);
});

it('lets neither fingers nor keys begin a game while a new version takes over', () => {
  offline.leaving = true;
  render(<Title game={gameWith(JSON.stringify(newProfile(3)))} />);
  expect(screen.getByTestId('start').closest('[inert]')).not.toBeNull();
  expect(screen.getByRole('status').closest('[inert]')).toBeNull();
  offline.leaving = false;
});
it('says so when nothing will be saved, and only then', () => {
  const { unmount } = render(<Title game={gameWith('null')} />);
  expect(screen.queryByText(/newer version/)).toBeNull();
  unmount();
  render(<Title game={gameWith('{"version":3}')} />);
  screen.getByText(/newer version/);
});

it('ends with a face and what they have to say, but not about a deadline nobody waited for', () => {
  const game = gameWith(JSON.stringify(newProfile(3))), state = newGame('4', 3), outcome = { contract: '4' as const, day: 100, goal: goalOf(state) };
  const said = (): string | null | undefined => screen.queryByTestId('said')?.textContent;
  game.outcome = { ...outcome, reason: 'late', said: lastWord(state, 'won') };
  const won = render(<PlateScreen game={game} />);
  expect(said()).toContain('Vex');
  won.unmount();
  for (const [reason, there] of [['late', true], ['command', true], ['gaveUp', false]] as const) {
    game.outcome = { ...outcome, reason, said: reason === 'gaveUp' ? null : lastWord(state, reason) };
    const lost = render(<LostScreen game={game} />);
    expect(said() !== undefined).toBe(there);
    lost.unmount();
  }
});

it('calls people by their names when a command of ours is lost to them', () => {
  const game = gameWith(JSON.stringify(newProfile(3))), state = newGame('6', 3);
  for (const [ally, words] of [['grund', 'and Odo’s command still stands.'], ['hollum', 'and the Elder’s command still stands.']] as const) {
    state.sides.ally = ally;
    game.outcome = { contract: '6', day: 46, goal: goalOf(state), reason: 'command', said: null };
    const lost = render(<LostScreen game={game} />);
    screen.getByText(`Day 46, ${words}`);
    lost.unmount();
  }
});
