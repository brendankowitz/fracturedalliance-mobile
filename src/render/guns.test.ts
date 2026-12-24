import { describe, expect, it } from 'vitest';
import { ground, TAU, turnBetween, type Point } from '@game/board';
import { inPicture, muzzle } from '@game/raid';
import { newBuilding } from '@game/state';
import { seenAt } from './art';
import { gunOf, muzzlesOf, pictureFor, type Gun } from './guns';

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

const gun = (kind: string): Gun => { const known = gunOf(kind); if (known === undefined) throw new Error(kind); return known; };
const apart = (a: Point | undefined, b: Point | undefined): number => (a === undefined || b === undefined ? Infinity : Math.hypot(a.x - b.x, a.y - b.y));

describe('The barrels', () => {
  it('of the twin turret end where its rounds start, at every heading', () => {
    const cell = 8, at = inPicture(ground(cell));
    for (let n = 0; n < 720; n += 1) {
      const turret = { ...newBuilding(1, 'turret', cell, 0), aim: (n / 720) * TAU }, ends = muzzlesOf(gun('turret'), turret.aim);
      for (const [end, left] of [[0, true], [1, false]] as const) {
        const from = muzzle(turret, left);
        // Where the picture was baked they are the same. In between, tilting cannot put both barrels right.
        expect(apart(ends[end], { x: from.x - at.x, y: from.y - at.y })).toBeLessThan(n % 30 === 0 ? 1 : 4);
      }
    }
  });
  it('jump by a few pixels at most when the next picture takes over', () => {
    for (const kind of ['popgun', 'turret', 'catcher']) {
      let before = muzzlesOf(gun(kind), 0);
      for (let n = 1; n <= 7200; n += 1) {
        const now = muzzlesOf(gun(kind), (n / 7200) * TAU);
        now.forEach((end, k) => { expect(apart(end, before[k]), `${kind} at ${n / 20}`).toBeLessThan(6.5); });
        before = now;
      }
    }
  });
  it('belong to turrets alone', () => { expect(gunOf('mine')).toBeUndefined(); });
});
