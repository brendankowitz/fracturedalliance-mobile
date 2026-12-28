import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { goalOf } from '@game/goal';
import { newGame } from '@game/newGame';
import { PLAIN } from '@game/rules';
import { NEW_TALE } from '@game/tale';
import { newProfile } from '@progress/profile';
import { Game } from '../Game';
import { offline } from '../offline';
import { lastWord } from '../story';
import { LostScreen, PlateScreen, Title } from './Screens';

vi.stubGlobal('matchMedia', () => new EventTarget());
vi.stubGlobal('ResizeObserver', class { observe = vi.fn(); disconnect = vi.fn(); });
const gameWith = (text: string): Game => new Game({ read: () => text, write: () => undefined });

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
  render(<Title game={gameWith('{"version":5}')} />);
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

it('says what went wrong, where there is something to say', () => {
  const game = gameWith(JSON.stringify(newProfile(3))), state = newGame('1', 3), why = 'The store was full.';
  for (const each of [why, null]) {
    game.outcome = { contract: '1', day: 100, goal: goalOf(state), reason: 'late', said: null, why: each };
    const lost = render(<LostScreen game={game} />);
    expect(screen.queryByTestId('why')?.textContent).toBe(each ?? undefined);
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

it('counts the walls of a command in a sentence of its own', () => {
  const game = gameWith(JSON.stringify(newProfile(3))), state = newGame('6', 3);
  for (const [ally, against, whose] of [['grund', 'hollum', 'Odo’s'], ['hollum', 'grund', 'The Elder’s']] as const) {
    state.sides.ally = ally;
    state.sides.walls[against] = 3;
    const goal = goalOf(state);
    expect(goal.text).toMatch(/: 3 of \d+ walls left$/);
    for (const [reason, said] of [['command', `Day 13. ${goal.text}.`], ['late', `${goal.text}.`]] as const) {
      game.outcome = { contract: '6', day: 13, goal, reason, said: null };
      const lost = render(<LostScreen game={game} />);
      screen.getByText(said);
      expect(said).toContain(`${whose} command: 3 of`);
      lost.unmount();
    }
  }
});

it.each([['way', 'Day 79. Still to do: reach the courthouse.'], ['door', 'Day 79, at the courthouse.'], ['sell', 'Day 79. Still to do: bring it to Helion’s ship.']] as const)('says in a whole sentence how far Tribunal got: %s', (phase, said) => {
  const game = gameWith(JSON.stringify({ ...newProfile(3), captain: 'union' })), state = newGame('7', 3);
  state.court.phase = phase;
  game.outcome = { contract: '7', day: 79, goal: goalOf(state), reason: 'command', said: null };
  render(<LostScreen game={game} />);
  screen.getByText(said);
});

it.each([
  ['7', 'shut', 'Day 16. Still to do: reach the harbour.'], ['6', 'shut', 'Day 16. Trust 2 of 4, raids held off 0 of 3.'], ['5b', 'shut', 'Day 16. Best barrage: 0 of 6 buildings.'],
  ['5a', 'choice', 'Day 16. Still to do: ask the court, or storm it.'], ['5b', 'asked', 'Day 16. The court would have seen us in 10 days.'], ['5a', 'guard', 'Day 16. Guards beaten: 0 of 8.'],
] as const)('says in whole sentences how far the new story got: %s %s', (contract, phase, said) => {
  const game = gameWith(JSON.stringify({ ...newProfile(3), tale: NEW_TALE })), state = newGame(contract, 3, { ...PLAIN, tale: NEW_TALE });
  state.storm.phase = phase;
  for (const reason of ['command', 'late'] as const) {
    game.outcome = { contract, day: reason === 'late' ? 17 : 16, goal: goalOf(state), reason, said: null };
    const { unmount } = render(<LostScreen game={game} />);
    screen.getByText(said);
    unmount();
  }
});

it('says what comes along to the next contract, where there is one and something comes', () => {
  const said = (contract: '4' | '7', brings: number): boolean => {
    const game = gameWith(JSON.stringify({ ...newProfile(3), tale: { ...NEW_TALE, brings } }));
    game.outcome = { contract, day: 100, goal: goalOf(newGame('4', 3)), reason: 'late', said: null };
    const { unmount } = render(<PlateScreen game={game} />), there = screen.queryByText('You bring 312 with you.') !== null;
    unmount();
    return there;
  };
  expect([said('4', 312), said('4', 0), said('7', 312)]).toEqual([true, false, false]);
});
