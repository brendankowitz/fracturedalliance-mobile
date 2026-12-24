import { describe, expect, it } from 'vitest';
import { FLAT, TAU } from '@game/board';
import { DAY, HAULER } from '@game/content';
import { newGame } from '@game/newGame';
import type { GameState } from '@game/state';
import { DOCKING } from './art';
import { ARRIVE, DEPART, haulerPose } from './paths';
import { pictureOf } from './Turned';

const SQUASH = 0.788;
type Seen = { readonly x: number; readonly y: number; readonly moored: number };
/** The biggest step it is drawn to take between two pictures, and whether it comes or goes with a pop where it can be seen. */
function drawn(at: (tick: number) => GameState, from: number, to: number): { step: number; light: number; pops: number[] } {
  let before: Seen | null | undefined, step = 0, light = 0;
  const pops: number[] = [], out = (pose: Seen): boolean => Math.abs(pose.x) > 280 || pose.y < -270;
  for (let half = from * 2; half < to * 2; half += 1) {
    const tick = Math.floor(half / 2), pose = haulerPose(at(tick), (half % 2) / 2);
    if (before && pose) { step = Math.max(step, Math.hypot(pose.x - before.x, pose.y - before.y)); light = Math.max(light, Math.abs(pose.moored - before.moored)); }
    if (before !== undefined && (before === null) !== (pose === null)) { const there = (pose ?? before) as Seen; if (!out(there)) pops.push(tick); }
    before = pose;
  }
  return { step, light, pops };
}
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

describe('The hauler, when something comes between', () => {
  const START = (HAULER.first - 1) * DAY, STAYS = HAULER.stays * DAY;
  /** A game whose rock is raided from one tick to another, told as the fleet tells it: a tick ahead, and `back` once it is over. */
  const raided = (begins: number, ends: number) => (tick: number): GameState => {
    const state = newGame('2', 3);
    state.tick = tick;
    if (tick >= begins) state.fleet.tied = begins;
    if (tick >= begins) state.fleet.away = { from: begins + 1, back: tick >= ends ? ends + Math.round(0.9 * DAY) : null };
    return state;
  };

  it('casts off from where it lay when a raid begins', () => {
    for (const at of [40, 41, 47, 55, 63]) {
      const { step, light, pops } = drawn(raided(START + at, START + STAYS * 4), START - ARRIVE, START + STAYS * 3);
      expect(step).toBeLessThan(4);
      expect(light).toBeLessThan(0.06);
      expect(pops).toEqual([]);
    }
  });
  it('does not leave twice when the raid ends too late for it to come back', () => {
    const { step, pops } = drawn(raided(START + 40, START + STAYS - 5), START - ARRIVE, START + STAYS + DEPART * 3);
    expect(step).toBeLessThan(4);
    expect(pops).toEqual([]);
  });
  it('turns away when the rock takes off under it', () => {
    for (const early of [80, 60, 30, 5]) {
      const since = START - Math.min(early, Math.floor(ARRIVE) - 2);
      const { step, pops } = drawn((tick) => {
        const state = newGame('2', 3);
        state.tick = tick;
        if (tick >= since) state.burn.flight = { x: 0, y: 0, beside: null, since, pace: 1, stalled: null };
        return state;
      }, START - ARRIVE, START + STAYS);
      expect(step).toBeLessThan(6);
      expect(pops).toEqual([]);
    }
  });
});
