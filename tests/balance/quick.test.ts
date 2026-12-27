import { beforeAll, describe, expect, it } from 'vitest';
import { DAY, TICKS_PER_SECOND } from '@game/content';
import { crisisOf } from '@game/crisis';
import { setupOf } from '@game/quick';
import { SHAPES } from '@game/shapes';
import { HABITS, playBelt, type Round } from './quick';

const PATIENCE = 300_000;
/** The same number of belts of every shape. */
const SEEDS = SHAPES.flatMap((shape) => Array.from({ length: 200 }, (_, n) => 1000 + n * 7919).filter((seed) => setupOf(seed).shape === shape).slice(0, 6));
const mean = (list: readonly number[]): number => list.reduce((sum, n) => sum + n, 0) / list.length;
const minutes = ({ day }: Round): number => (day * DAY) / TICKS_PER_SECOND / 60;

describe('the open belt', () => {
  const rounds = new Map<string, readonly Round[]>(), of = (name: string): readonly Round[] => rounds.get(name) ?? [];
  const score = (name: string): number => mean(of(name).map(({ filled }) => filled));
  /** The one that buys all it can shows whether that pays. It is not one of the good ways to play. */
  const careful = HABITS.filter((habit) => habit.careful && habit.name !== 'buyer').map(({ name }) => name), all = (): readonly Round[] => careful.flatMap(of);
  // One at a time, so that a busy machine has all its patience for each of them.
  for (const habit of HABITS) beforeAll(() => { rounds.set(habit.name, SEEDS.map((seed) => playBelt(seed, habit))); }, PATIENCE);

  it('is as kind to digging as to rent and trade, or to fighting, or to a bit of each', () => {
    const scores = careful.map(score);
    expect(Math.min(...scores)).toBeGreaterThan(7);
    expect(Math.max(...scores) - Math.min(...scores)).toBeLessThan(2);
  });
  it('is really played in different ways', () => {
    const bought = (name: string): number => mean(of(name).map((round) => round.bought)), hits = (name: string): number => mean(of(name).map((round) => round.hits)), saved = (name: string): number => mean(of(name).map((round) => round.downed));
    expect(bought('landlord')).toBeGreaterThan(1.5 * bought('digger'));
    // Two turrets reach the whole sky, so a digger's shoot down nearly as many as a fighter's six. What the other four save is buildings.
    expect(saved('fighter')).toBeGreaterThan(saved('digger'));
    expect(hits('fighter')).toBeLessThan(0.75 * hits('digger'));
  });
  it('is over much sooner for the careless', () => { expect(score('careless')).toBeLessThan(0.75 * Math.min(...careful.map(score))); });
  it('cannot be bought: Odo has little, and whoever takes all of it does worse than whoever digs', () => {
    expect(mean(of('buyer').map(({ bought }) => bought))).toBeGreaterThan(2 * mean(all().map(({ bought }) => bought)));
    expect(score('buyer')).toBeLessThan(Math.max(...careful.map(score)));
    expect(score('buyer')).toBeLessThan(mean(careful.map(score)));
  });
  it.each(SHAPES)('takes a careful player ten to fourteen minutes at normal speed, and always ends: %s', (shape) => {
    const here = all().filter(({ state }) => state.quick.shape === shape);
    expect(mean(here.map(minutes))).toBeGreaterThan(10);
    expect(mean(here.map(minutes))).toBeLessThan(14);
    expect(Math.max(...here.map(minutes))).toBeLessThan(15);
    expect(here.every(({ over }) => over !== 'endless')).toBe(true);
  });
  /** How many in a hundred of those who saw the crisis to its end held it. */
  const held = (list: readonly Round[]): number => { const met = list.filter(({ state }) => state.crisis.over !== null); return (100 * met.filter(({ state }) => state.crisis.over === 'held').length) / met.length; };
  describe.each(['recall', 'tide', 'caretakers'] as const)('has a crisis: %s', (id) => {
    const seeds = SHAPES.flatMap((shape) => Array.from({ length: 400 }, (_, n) => 1000 + n * 7919).filter((seed) => crisisOf(seed) === id && setupOf(seed).shape === shape).slice(0, 4));
    const ready: Round[] = [], idle = new Map<string, readonly Round[]>();
    // Again one at a time, each with all the patience.
    for (const habit of HABITS) if (careful.includes(habit.name)) {
      beforeAll(() => { ready.push(...seeds.map((seed) => playBelt(seed, { ...habit, heeds: true }))); }, PATIENCE);
      beforeAll(() => { idle.set(habit.name, seeds.map((seed) => playBelt(seed, { ...habit, heeds: false }))); }, PATIENCE);
    }
    it('that whoever gets ready for it mostly holds, and whoever changes nothing mostly does not', () => {
      const idlers = [...idle.values()].flat();
      expect(held(ready)).toBeGreaterThan(60);
      expect(held(ready)).toBeLessThan(95);
      // Those with many turrets hold the recall as they are.
      expect(held([...idle.get('digger') ?? [], ...idle.get('landlord') ?? []])).toBeLessThan(25);
      // Losing it is not the end: the round goes on to its three misses.
      expect(idlers.every(({ over }) => over === 'short')).toBe(true);
      // Whoever hears the warning and does nothing must not come out ahead.
      const gain = mean(ready.map(({ filled }) => filled)) - mean(idlers.map(({ filled }) => filled));
      expect(gain).toBeGreaterThan(id === 'recall' ? 0 : 0.4);
      expect(gain).toBeLessThan(1.5);
    });
  });
  it('has something to decide for every hauler, to the end', () => {
    for (let n = 2; n <= 12; n += 1) {
      const played = all().filter(({ state }) => state.quick.hauler > n);
      if (played.length < 8) continue;
      expect(mean(played.map(({ decided }) => decided.filter((hauler) => hauler === n).length)), `hauler ${n}`).toBeGreaterThanOrEqual(1);
    }
  });
});
