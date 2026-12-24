import { describe, expect, it } from 'vitest';
import { FLAT, TAU } from '@game/board';
import { DAY, HAULER } from '@game/content';
import { newGame } from '@game/newGame';
import { DOCKING } from './art';
import { ARRIVE, DEPART, haulerPose } from './paths';
import { pictureOf } from './Turned';

const SQUASH = 0.788;
/** A visit of the hauler, as it is drawn: 60 pictures a second, from before it comes until it has gone. */
function visit(): { readonly x: number; readonly y: number; readonly angle: number; readonly baked: number; readonly thrust: number; readonly moored: number }[] {
  const state = newGame('1', 3), start = (HAULER.first - 1) * DAY, seen = [];
  for (let half = 0; half < 2 * (ARRIVE + HAULER.stays * DAY + DEPART); half += 1) {
    state.tick = start - ARRIVE + Math.floor(half / 2);
    const pose = haulerPose(state, (half % 2) / 2);
    if (pose === null) continue;
    const angle = Math.atan2(Math.sin(pose.heading) * FLAT, Math.cos(pose.heading));
    seen.push({ ...pose, angle, baked: Math.atan2(Math.sin(angle) / SQUASH, Math.cos(angle)) });
  }
  return seen;
}

describe('The hauler, as it comes in and leaves', () => {
  const seen = visit(), pairs = seen.slice(1).map((now, n) => ({ now, before: seen[n] ?? now }));

  it('never jumps, not even when it docks or casts off', () => {
    for (const { now, before } of pairs) expect(Math.hypot(now.x - before.x, now.y - before.y)).toBeLessThan(4);
    const docking = pairs.filter(({ now, before }) => (now.thrust > 0) !== (before.thrust > 0));
    expect(docking).toHaveLength(2);
    for (const { now, before } of docking) expect(Math.hypot(now.x - before.x, now.y - before.y)).toBeLessThan(0.3);
  });
  it('turns one way only as it comes in, and one way only as it leaves', () => {
    const dock = seen.findIndex(({ moored }) => moored === 1), turns = pairs.map(({ now, before }) => now.baked - before.baked);
    // It may dip a hair at first. After that it only flattens out.
    expect(Math.max(...turns.slice(0, dock))).toBeLessThan(0.004);
    expect(Math.max(...turns.slice(dock))).toBeLessThan(1e-9);
  });
  it('has a picture within a degree and a half of every heading it takes, and never goes back to the one before', () => {
    const frames: number[] = [];
    for (const { baked } of seen) {
      const { frame, taken } = pictureOf('docking', baked);
      expect(Math.abs(baked - taken)).toBeLessThan((1.5 / 360) * TAU);
      if (frames.at(-1) !== frame) frames.push(frame);
    }
    expect(Math.max(...frames)).toBeLessThan(DOCKING.count);
    // Once the bow comes up it never goes down again.
    const top = frames.indexOf(Math.max(...frames));
    expect(frames.slice(top)).toEqual([...frames.slice(top)].sort((a, b) => b - a));
    expect(top).toBeLessThan(3);
  });
  it('fades its engines and the light at the dock', () => {
    for (const { now, before } of pairs) {
      expect(Math.abs(now.thrust - before.thrust)).toBeLessThan(0.06);
      expect(Math.abs(now.moored - before.moored)).toBeLessThan(0.06);
    }
  });
});
