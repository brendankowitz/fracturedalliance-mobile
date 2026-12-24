import { describe, expect, it } from 'vitest';
import { FLAT, TAU, turnBetween } from '@game/board';
import { pictureFor, seenAt } from './art';

describe('A picture that is baked from 24 sides', () => {
  it('points exactly where it should on the board, and does not jump when the next picture takes over', () => {
    let before = pictureFor(0), changes = 0;
    for (let n = 1; n <= 7200; n += 1) {
      const heading = (n / 7200) * TAU, now = pictureFor(heading), taken = seenAt((now.frame / 24) * TAU, 0.788);
      expect(Math.abs(turnBetween(taken + now.tilt, seenAt(heading, FLAT)))).toBeLessThan(1e-9);
      expect(Math.abs(now.tilt)).toBeLessThan(0.18);
      if (now.frame !== before.frame) changes += 1;
      before = now;
    }
    expect(changes).toBe(24);
  });
});
