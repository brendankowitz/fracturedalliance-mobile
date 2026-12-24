import { expect, it } from 'vitest';
import { newGame } from '@game/newGame';
import { CARELESS, SENSIBLE, settle, SLOW, type Manner, type Settled } from './settler';

/** The first 24 seeds have every shape of belt among them. */
const all = (manner: Manner): Settled[] => Array.from({ length: 24 }, (_, n) => settle(newGame('3a', n + 1), manner));
const won = (runs: readonly Settled[]): Settled[] => runs.filter(({ state }) => state.result === 'won');

it('Unclaimed: a sensible player wins on every belt, with days to spare', () => {
  const runs = all(SENSIBLE);
  expect(new Set(runs.map(({ state }) => state.belt.shape)).size).toBe(6);
  expect(won(runs)).toHaveLength(24);
  expect(Math.max(...runs.map(({ day }) => day))).toBeLessThanOrEqual(120);
});
it('Unclaimed: a slow one finds Odo there first, and still wins more often than not', () => {
  const runs = all(SLOW);
  expect(won(runs).length).toBeGreaterThan(14);
  expect(runs.filter(({ claimed }) => claimed !== null).length).toBeGreaterThan(8);
});
it('Unclaimed: whoever never opens the map loses, however good the colony', () => {
  expect(won(all(CARELESS))).toEqual([]);
});
