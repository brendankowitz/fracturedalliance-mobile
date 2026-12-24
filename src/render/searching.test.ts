import { describe, expect, it } from 'vitest';
import { createRng } from '@game/rng';
import { newSearch, search } from './searching';

const FRAME = 1 / 60;

describe('A turret with nothing to shoot at', () => {
  it('looks around slowly, with rests, to both sides and never far', () => {
    const rng = createRng(4), random = (): number => rng.next(), turret = newSearch(random);
    let moving = 0, most = 0, least = 0;
    for (let n = 0; n < 60 * 120; n += 1) {
      const before = turret.off;
      search(turret, 'idle', FRAME, 1, random);
      const moved = Math.abs(turret.off - before);
      expect(moved).toBeLessThan(0.02);
      if (moved > 0) moving += 1;
      most = Math.max(most, turret.off); least = Math.min(least, turret.off);
    }
    expect(moving / (60 * 120)).toBeGreaterThan(0.08);
    expect(moving / (60 * 120)).toBeLessThan(0.4);
    expect(most).toBeGreaterThan(0.4); expect(most).toBeLessThanOrEqual(1.31);
    expect(least).toBeLessThan(-0.4); expect(least).toBeGreaterThanOrEqual(-1.31);
  });

  it('looks around more often at a higher pace, and is still smooth', () => {
    const turns = (pace: number): number => {
      const rng = createRng(4), random = (): number => rng.next(), turret = newSearch(random);
      let count = 0;
      for (let n = 0; n < 60 * 120; n += 1) {
        const { off, to } = turret;
        search(turret, 'idle', FRAME, pace, random);
        expect(Math.abs(turret.off - off)).toBeLessThan(0.035);
        if (turret.to !== to) count += 1;
      }
      return count;
    };
    expect(turns(1.8)).toBeGreaterThan(turns(1) * 1.5);
  });

  it('is back on its aim within a tenth of a second when somebody comes, and stays there', () => {
    const turret = { off: 1.3, to: 1.3, rest: 2 };
    for (let n = 0; n < 6; n += 1) search(turret, 'alarm', FRAME);
    expect(turret.off).toBe(0);
    for (let n = 0; n < 600; n += 1) { search(turret, 'alarm', FRAME); expect(turret.off).toBe(0); }
  });

  it('does not move without power, asleep, or for a player who wants less movement', () => {
    const turret = { off: 0.7, to: -0.3, rest: 0 };
    for (let n = 0; n < 600; n += 1) search(turret, 'still', FRAME);
    expect(turret.off).toBe(0.7);
  });
});
