/** How long the two belts after the new story last, for somebody who pays attention and for somebody who does not. */
import { expect, it } from 'vitest';
import { scoreOf } from '@game/quick';
import { playScenario, type Outcome, type Way } from './scenarios';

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
it('when it is all ours paying and closing both work, end differently, and are best together', () => {
  const play = (way: Way): Outcome[] => SEEDS.map((seed) => playScenario('owned', seed, true, undefined, 700, way)), pays = play('pays'), outs = play('shuts'), both = play('both'), poor = SEEDS.map((seed) => playScenario('owned', seed, false));
  // Whoever buys the last few with everything the others left behind may last longer than any of them, but not by much.
  const late = minutesOf(play('late'));
  expect(middle(late)).toBeGreaterThan(middle(minutesOf(both)));
  expect([middle(late) <= 38, Math.max(...late) <= 45]).toEqual([true, true]);
  const [least, most] = range(minutesOf([...pays, ...outs, ...both])), [worst, best] = range(minutesOf(poor)), money = (all: readonly Outcome[]): number => middle(all.map(({ state }) => state.credits).sort((a, b) => a - b));
  // The best saw off 29 haulers, and the last of them leaves half a minute after the count.
  expect([least >= 12, most <= 30, most - least >= 8, worst >= 6, best <= 12]).toEqual([true, true, true, true, true]);
  for (const way of [pays, outs]) expect(middle(minutesOf(both))).toBeGreaterThan(middle(minutesOf(way)) + 2);
  // One ends with every lamp on and nothing in the bank, and the other rich and in the dark.
  expect(money(outs)).toBeGreaterThan(3 * money(pays));
  expect(pays.every(({ state }) => state.owned.closed.length === 0)).toBe(true);
  expect(outs.every(({ state }) => state.owned.closed.length > 5)).toBe(true);
}, 400000);
it('when it is all ours nobody holds out for ever with whoever the lights bring', () => {
  const all = SEEDS.map((seed) => playScenario('owned', seed, true, undefined, 1100, 'light'));
  expect(all.every(({ state }) => state.owned.closed.length > 5)).toBe(true);
  expect(middle(minutesOf(all))).toBeLessThanOrEqual(38);
  expect(Math.max(...all.map(({ state }) => scoreOf(state)))).toBeLessThanOrEqual(45);
}, 400000);
it('when it is all ours nobody holds out for ever behind pop guns', () => {
  const all = SEEDS.map((seed) => playScenario('owned', seed, true, undefined, 700, 'guns'));
  expect(range(minutesOf(all))[1]).toBeLessThanOrEqual(30);
  expect(Math.max(...all.map(({ state }) => scoreOf(state)))).toBeLessThanOrEqual(30);
}, 400000);
