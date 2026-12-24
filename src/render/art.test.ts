import { describe, expect, it } from 'vitest';
import { TAU, turnBetween } from '@game/board';
import { pictureFor, seenAt } from './art';

describe('A turret, baked from 24 sides', () => {
  it('is not tilted where it was baked', () => {
    for (let n = 0; n < 24; n += 1) {
      const { frame, tilt } = pictureFor((n / 24) * TAU);
      expect(frame).toBe(n);
      expect(tilt).toBeCloseTo(0, 9);
    }
  });
  it('points exactly where it aims in between, with little tilt, also where the next picture takes over', () => {
    for (let n = 0; n < 7200; n += 1) {
      const heading = (n / 7200) * TAU, { frame, tilt } = pictureFor(heading);
      expect(Math.abs(turnBetween(seenAt((frame / 24) * TAU) + tilt, seenAt(heading)))).toBeLessThan(1e-9);
      // Half a step of 15 degrees, where the squashed circle is seen to turn fastest.
      expect(Math.abs(tilt)).toBeLessThan(0.21);
    }
  });
});
