import { expect, it } from 'vitest';
import { newGame } from '@game/newGame';
import { PLAIN, type ConditionId } from '@game/rules';
import { CARELESS, SENSIBLE, settle, SLOW, type Manner, type Settled } from './settler';

/** The first 24 seeds have every shape of belt among them. */
const all = (manner: Manner, condition: ConditionId | null = null): Settled[] => Array.from({ length: 24 }, (_, n) => settle(newGame('3a', n + 1, { ...PLAIN, condition }), manner));
const won = (runs: readonly Settled[]): Settled[] => runs.filter(({ state }) => state.result === 'won');

it.each([null, 'dust', 'frost', 'minefield'] as const)('Unclaimed: a sensible player wins on every belt, with days to spare (%s)', (condition) => {
  const runs = all(SENSIBLE, condition);
  expect(new Set(runs.map(({ state }) => state.belt.shape)).size).toBe(6);
  expect(won(runs)).toHaveLength(24);
  expect(Math.max(...runs.map(({ day }) => day))).toBeLessThanOrEqual(110);
});
it('Unclaimed: a slow one finds Odo there first, and still wins more often than not', () => {
  const runs = all(SLOW);
  expect(won(runs).length).toBeGreaterThan(14);
  expect(runs.filter(({ claimed }) => claimed !== null).length).toBeGreaterThan(8);
});
it('Unclaimed: whoever never opens the map loses, however good the colony', () => {
  expect(won(all(CARELESS))).toEqual([]);
});
