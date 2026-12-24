import { expect, it } from 'vitest';
import { newGame } from '@game/newGame';
import { PLAIN, type ConditionId } from '@game/rules';
import { CARELESS, SENSIBLE, settle, SLOW, type Manner, type Settled } from './settler';

const FIRST = Array.from({ length: 24 }, (_, n) => n + 1);
/** Belts where something once went wrong: a freighter that never got to unload, and Odo one day ahead of us. The rest are any. */
const MORE = [47514, 15838, 1081, 1036, ...Array.from({ length: 60 }, (_, n) => 5000 + n * 37)];
/** The first 24 seeds have every shape of belt among them. */
const all = (manner: Manner, condition: ConditionId | null = null, seeds: readonly number[] = FIRST): Settled[] => seeds.map((seed) => settle(newGame('3a', seed, { ...PLAIN, condition }), manner));
const won = (runs: readonly Settled[]): Settled[] => runs.filter(({ state }) => state.result === 'won');

it.each([null, 'dust', 'frost', 'minefield'] as const)('Unclaimed: a sensible player wins on every belt, with days to spare (%s)', (condition) => {
  const runs = all(SENSIBLE, condition, [...FIRST, ...MORE]);
  expect(new Set(runs.map(({ state }) => state.belt.shape)).size).toBe(6);
  expect(won(runs)).toHaveLength(FIRST.length + MORE.length);
  expect(Math.max(...runs.map(({ day }) => day))).toBeLessThanOrEqual(110);
});
it('Unclaimed: a slow one finds Odo there first, and still wins more often than not', () => {
  const runs = all(SLOW);
  expect(won(runs).length).toBeGreaterThan(14);
  expect(runs.filter(({ claimed }) => claimed !== null).length).toBeGreaterThan(4);
});
it('Unclaimed: whoever never opens the map loses, however good the colony', () => {
  expect(won(all(CARELESS))).toEqual([]);
});
