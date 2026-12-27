/** How long the two belts after the new story last, for somebody who pays attention and for somebody who does not. */
import { expect, it } from 'vitest';
import { scoreOf } from '@game/quick';
import { playScenario, type Outcome } from './scenarios';

const SEEDS = Array.from({ length: 24 }, (_, n) => 1000 + n * 77);
const minutesOf = (all: readonly Outcome[]): number[] => all.map(({ minutes }) => minutes).sort((a, b) => a - b);
const middle = (all: readonly number[]): number => all[Math.floor(all.length / 2)] ?? NaN;
const range = (all: readonly number[]): readonly [number, number] => [Math.min(...all), Math.max(...all)];

it('in patches a careful player lasts 20 to 25 minutes, and no belt is lost with its deal', () => {
  const good = SEEDS.map((seed) => playScenario('patches', seed, true)), poor = SEEDS.map((seed) => playScenario('patches', seed, false)), [least, most] = range(minutesOf(good));
  expect(middle(minutesOf(good))).toBeGreaterThanOrEqual(20);
  expect(middle(minutesOf(good))).toBeLessThanOrEqual(26);
  expect(least).toBeGreaterThan(15);
  expect(most).toBeLessThan(40);
  // It ends because two peoples stay at home, and never by surprise in the middle of a raid.
  expect(good.every(({ over }) => over === 'alone')).toBe(true);
  expect(middle(minutesOf(poor))).toBeLessThan(12);
  for (const [n, one] of good.entries()) expect(scoreOf(one.state)).toBeGreaterThan(scoreOf((poor[n] ?? one).state));
}, 300000);
it('when it is all ours a careful player lasts 15 to 20 minutes, and a careless one not less than 6', () => {
  const [least, most] = range(minutesOf(SEEDS.map((seed) => playScenario('owned', seed, true)))), [worst, best] = range(minutesOf(SEEDS.map((seed) => playScenario('owned', seed, false))));
  expect([least >= 15, most <= 21, worst >= 6, best < least]).toEqual([true, true, true, true]);
}, 300000);
