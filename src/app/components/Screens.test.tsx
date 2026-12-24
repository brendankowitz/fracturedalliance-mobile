import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { newProfile } from '@progress/profile';
import { Game } from '../Game';
import { EndScreen, Title } from './Screens';

vi.stubGlobal('matchMedia', () => new EventTarget());
const gameWith = (text: string): Game => new Game({ read: () => text, write: () => undefined });

it('names the contract that can be played again, and counts the ones still to come', () => {
  const game = gameWith(JSON.stringify(newProfile(3)));
  game.profile = { ...game.profile, contract: '2' };
  const { unmount } = render(<EndScreen game={game} />);
  screen.getByRole('button', { name: 'Play Company on a new rock' });
  screen.getByText(/^Five more contracts, the open belt/);
  unmount();
  game.profile = { ...game.profile, contract: '3a' };
  render(<EndScreen game={game} />);
  screen.getByRole('button', { name: 'Play Unclaimed on a new rock' });
  screen.getByText(/^Four more contracts/);
});

it('says so when nothing will be saved, and only then', () => {
  const { unmount } = render(<Title game={gameWith('null')} />);
  expect(screen.queryByText(/newer version/)).toBeNull();
  unmount();
  render(<Title game={gameWith('{"version":3}')} />);
  screen.getByText(/newer version/);
});
