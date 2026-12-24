import { describe, expect, it } from 'vitest';
import { DAY, HAULER } from '@game/content';
import { newGame } from '@game/newGame';
import type { GameState } from '@game/state';
import { Comings, type Shown } from './Comings';
import { ARRIVE, DEPART, haulerPose } from './paths';

const START = (HAULER.first - 1) * DAY, BACK = Math.round(0.9 * DAY);
/** The most that any ship that can be seen moves, comes or goes between two pictures, 60 a second. */
function watched(at: (tick: number) => GameState, from: number, to: number, speed = 1): { readonly step: number; readonly pop: number; readonly two: boolean } {
  const comings = new Comings(), far = (a: Shown, b: Shown): number => Math.hypot(a.pose.x - b.pose.x, a.pose.y - b.pose.y);
  let before: readonly Shown[] = [], step = 0, pop = 0, two = false;
  for (let now = from; now < to; now += speed / 2) {
    const tick = Math.floor(now), seen = comings.follow(haulerPose(at(tick), now - tick), 1 / 60, speed / 2);
    // Each one is the nearest of those before it, or it is new. Then it must be all but invisible, and so must one that is gone.
    for (const [some, others] of [[seen, before], [before, seen]] as const) for (const ship of some) {
      const near = others.filter((other) => far(ship, other) < 20 * speed && Math.abs(ship.alpha - other.alpha) < 0.1);
      if (near.length === 0) pop = Math.max(pop, ship.alpha); else step = Math.max(step, Math.min(...near.map((other) => far(ship, other))));
    }
    two ||= seen.length > 1;
    before = seen;
  }
  return { step, pop, two };
}

describe('The hauler, as it is drawn', () => {
  /** Under way from one tick to another. */
  const flown = (since: number, halt: number) => (tick: number): GameState => {
    const state = newGame('2', 3);
    state.tick = tick;
    if (tick >= since && tick < halt) state.burn.flight = { x: 0, y: 0, beside: null, since, pace: 1, stalled: null };
    if (tick >= START && since < START && halt > START) state.burn.skipped = 0;
    return state;
  };
  const raided = (begins: number, ends: number) => (tick: number): GameState => {
    const state = newGame('2', 3);
    state.tick = tick;
    if (tick >= begins) state.fleet = { ...state.fleet, tied: begins, away: { from: begins + 1, back: tick >= ends ? ends + BACK : null } };
    return state;
  };
  it('is one ship that never jumps or fades on an ordinary visit, at any speed', () => {
    const plain = (tick: number): GameState => { const state = newGame('2', 3); state.tick = tick; return state; };
    for (const speed of [1, 2, 4]) {
      const { step, two } = watched(plain, START - ARRIVE - 9, START + HAULER.stays * DAY + DEPART - 5, speed);
      expect(step).toBeLessThan(5 * speed);
      expect(two).toBe(false);
    }
  });
  it('fades from one way to the other when we halt while it turns away', () => {
    for (const early of [100, 60, 30]) for (const after of [5, 40, 90, 140]) {
      const { step, pop } = watched(flown(START - early, START - early + after), START - ARRIVE - 9, START + 300);
      expect(step, `${early} ${after}`).toBeLessThan(10);
      expect(pop, `${early} ${after}`).toBeLessThan(0.05);
    }
    expect(watched(flown(START - 60, START - 20), START - ARRIVE - 9, START + 300).two).toBe(true);
  });
  it('fades when a raid is over before it was out of sight', () => {
    for (const lasts of [5, 40, 90, 140, 200]) {
      const { step, pop } = watched(raided(START + 200, START + 200 + lasts), START - ARRIVE - 9, START + 700);
      expect(step, String(lasts)).toBeLessThan(10);
      expect(pop, String(lasts)).toBeLessThan(0.05);
    }
  });
  it('does not take a slow phone for a jump, and does not haunt the next rock', () => {
    const comings = new Comings(), pose = { x: 0, y: 0, heading: 0, thrust: 1, moored: 0 };
    comings.follow(pose, 0.02, 1);
    expect(comings.follow({ ...pose, x: 40 }, 0.25, 7)).toHaveLength(1);
    expect(comings.follow({ ...pose, x: 340 }, 0.02, 1)).toHaveLength(2);
    comings.clear();
    expect(comings.follow(null, 0.02, 1)).toEqual([]);
  });
});
