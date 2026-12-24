import { beforeAll, describe, expect, it } from 'vitest';
import { DAY, TICKS_PER_SECOND } from '@game/content';
import { HABITS, playBelt, type Round } from './quick';

const SEEDS = Array.from({ length: 12 }, (_, n) => 1000 + n * 1777), PATIENCE = 200_000;
const mean = (list: readonly number[]): number => list.reduce((sum, n) => sum + n, 0) / list.length;

describe('the open belt', () => {
  const rounds = new Map<string, readonly Round[]>(), of = (name: string): readonly Round[] => rounds.get(name) ?? [];
  const score = (name: string): number => mean(of(name).map(({ filled }) => filled));
  const careful = HABITS.filter((habit) => habit.careful).map(({ name }) => name);
  beforeAll(() => { for (const habit of HABITS) rounds.set(habit.name, SEEDS.map((seed) => playBelt(seed, habit))); }, PATIENCE);

  it('is as kind to digging as to rent and trade, or to fighting, or to a bit of each', () => {
    const scores = careful.map(score);
    expect(Math.min(...scores)).toBeGreaterThan(9);
    expect(Math.max(...scores) - Math.min(...scores)).toBeLessThan(3.5);
  });
  it('is really played in different ways', () => {
    const bought = (name: string): number => mean(of(name).map((round) => round.bought)), saved = (name: string): number => mean(of(name).map((round) => round.downed));
    expect(bought('landlord')).toBeGreaterThan(3 * bought('digger'));
    expect(saved('fighter')).toBeGreaterThan(1.3 * saved('digger'));
  });
  it('is over much sooner for the careless', () => { expect(score('careless')).toBeLessThan(0.6 * Math.min(...careful.map(score))); });
  it('takes ten to twenty minutes at normal speed, and always ends', () => {
    for (const name of careful) {
      const minutes = mean(of(name).map(({ day }) => (day * DAY) / TICKS_PER_SECOND / 60));
      expect(minutes).toBeGreaterThan(10);
      expect(minutes).toBeLessThan(20);
      expect(of(name).every(({ over }) => over !== 'endless')).toBe(true);
    }
  });
});
