import { beforeAll, describe, expect, it, vi } from 'vitest';
import { BOAT, DOCK } from '@game/rescue';
import { RESCUE_LINES } from '../../../story/tale/rescue';
import { loadTale } from '../told';
import { speech, spokenIn } from '../../audio/speech';
import { Fetching, THUMB } from './rescue';

const FRAME = 1 / 60;
beforeAll(loadTale);
function begin(seen = false) {
  const cue = vi.fn(), done = vi.fn(), rescue = new Fetching(3, seen, { cue, changed: () => undefined, done });
  rescue.show({ draw: () => undefined, knock: () => undefined });
  const on = (seconds: number): void => { for (let t = 0; t < seconds; t += FRAME) rescue.update(FRAME); };
  return { rescue, cue, done, on };
}
/** Held in the hatch, so that the rest goes by itself. */
const dock = (rescue: Fetching): void => { Object.assign(rescue.flight.ship, { x: BOAT.x + DOCK.x, y: BOAT.y + DOCK.y, speed: 0 }); };

describe('fetching Odo', () => {
  it('lets him finish before he says the next thing, unless it cannot wait', () => {
    const say = vi.spyOn(speech, 'say').mockImplementation(() => { speech.goesOn = true; return Promise.resolve(true); }), { rescue, cue, on } = begin();
    rescue.press(1, { x: 200, y: 600 });
    dock(rescue);
    on(4);
    // He is aboard, and says so at once. What comes after it waits for him.
    expect(rescue.line).toBe('rescue-aboard');
    on(6);
    expect(rescue.line).toBe('rescue-aboard');
    speech.goesOn = false;
    on(0.1);
    expect(rescue.line).toBe('rescue-away');
    expect(say.mock.calls).toEqual([[['rescue-start']], [['rescue-aboard']], [['rescue-away']]]);
    expect(cue).not.toHaveBeenCalledWith('hail');
    say.mockRestore();
    speech.goesOn = false;
  });
  it('waits for the first thumb, and again after the game was put away', () => {
    const { rescue, on } = begin();
    on(5);
    expect(rescue.flight.time).toBe(0);
    rescue.press(1, { x: 200, y: 600 });
    on(1);
    expect(rescue.flight.time).toBeGreaterThan(0.9);
    rescue.rest();
    const { time } = rescue.flight;
    on(5);
    expect(rescue.flight.time).toBe(time);
  });
  it('flies with the arrow keys as well, from the start, and softly enough for the hatch', () => {
    const { rescue, on } = begin();
    rescue.steer(0, -1);
    expect([rescue.waits, rescue.hint, rescue.push]).toEqual([false, null, { x: 0, y: -1 }]);
    on(2);
    expect(rescue.flight.ship.y).toBeLessThan(-60);
    // Clear of the wreckage, straight below the hatch.
    rescue.steer(1, -1);
    expect(Math.hypot(rescue.push?.x ?? 0, rescue.push?.y ?? 0)).toBeCloseTo(1);
    rescue.steer(0, -1);
    Object.assign(rescue.flight.ship, { x: BOAT.x, y: BOAT.y + 200, speed: 0, heading: -Math.PI / 2 });
    for (let t = 0; t < 12 && rescue.flight.phase === 'fly'; t += FRAME) rescue.update(FRAME);
    expect(rescue.flight.phase).toBe('aboard');
    rescue.steer(0, 0);
    expect(rescue.push).toBeNull();
  });
  it('lets go of the keys when the game is put away, and goes on with them', () => {
    const { rescue } = begin();
    rescue.steer(0, -1);
    rescue.rest();
    expect([rescue.push, rescue.waits]).toEqual([null, true]);
    rescue.steer(0, -1);
    expect(rescue.waits).toBe(false);
  });
  it('takes the middle along with a thumb that goes far', () => {
    const { rescue } = begin();
    rescue.press(1, { x: 200, y: 600 });
    rescue.move(1, { x: 200, y: 600 - 3 * THUMB });
    expect(rescue.push?.y).toBeCloseTo(-1);
    rescue.move(1, { x: 200, y: 600 - 2 * THUMB });
    expect(rescue.push?.y).toBeCloseTo(0);
    rescue.move(2, { x: 0, y: 0 });
    expect(rescue.push?.y).toBeCloseTo(0);
  });
  it('begins again at once after a failure, with a word from Odo, and grows kinder after two', () => {
    const { rescue, done } = begin();
    rescue.press(1, { x: 200, y: 600 });
    const lines = [1, 2, 3].map(() => { rescue.flight.seen = 1.1; const lost = rescue.flight; let after = 0; while (rescue.flight === lost) { rescue.update(FRAME); after += FRAME; } expect(after).toBeLessThan(2.1); return [rescue.line, rescue.flight.kindness]; });
    expect(lines).toEqual([['rescue-seen-1', 0], ['rescue-kinder', 1], ['rescue-seen-2', 1]]);
    expect(done).not.toHaveBeenCalled();
  });
  it('calls back once, and leaves every line of the end the time to be spoken', () => {
    const { rescue, done } = begin(), from: [string, number][] = [];
    rescue.press(1, { x: 200, y: 600 });
    rescue.lift(1);
    dock(rescue);
    let t = 0;
    for (; t < 40 && done.mock.calls.length === 0; t += FRAME) { rescue.update(FRAME); if (from.at(-1)?.[0] !== rescue.line) from.push([rescue.line, t]); }
    for (let n = 0; n < 100; n += 1) rescue.update(FRAME);
    expect(done.mock.calls).toEqual([['finished']]);
    expect(from.map(([line]) => line)).toEqual(['rescue-start', 'rescue-aboard', 'rescue-away', 'rescue-burst']);
    from.slice(1).forEach(([line, at], n) => { expect((from[n + 2]?.[1] ?? t) - at).toBeGreaterThanOrEqual(spokenIn(RESCUE_LINES[line as keyof typeof RESCUE_LINES]) - 0.1); });
  });
  it('can only be skipped by somebody who has seen it', () => {
    const first = begin(), again = begin(true);
    first.rescue.skip();
    again.rescue.skip();
    again.rescue.skip();
    expect(first.done).not.toHaveBeenCalled();
    expect(again.done.mock.calls).toEqual([['skipped']]);
  });
  it('says once that it was broken off, and nothing after that', () => {
    const { rescue, done, on } = begin(true);
    rescue.breakOff();
    rescue.skip();
    dock(rescue);
    rescue.press(1, { x: 200, y: 600 });
    on(20);
    expect(done.mock.calls).toEqual([['brokenOff']]);
  });
  it('is heard: his pump grows lower and fainter, and he keeps quiet while the light goes about', () => {
    const { rescue, cue, on } = begin();
    rescue.press(1, { x: 200, y: 600 });
    rescue.lift(1);
    on(0.1);
    rescue.flight.air = 0.2;
    on(3.5);
    const pumps = cue.mock.calls.filter(([name]) => name === 'pip').map(([, how]) => how as { pitch: number; strength: number });
    expect(pumps.at(-1)?.pitch).toBeLessThan((pumps[0]?.pitch ?? 0) - 4);
    expect(pumps.at(-1)?.strength).toBeLessThan(pumps[0]?.strength ?? 0);
    const near = begin();
    near.rescue.press(1, { x: 200, y: 600 });
    near.rescue.lift(1);
    Object.assign(near.rescue.flight.ship, { y: BOAT.y + 200 });
    near.on(2);
    const knocks = (): number => near.cue.mock.calls.filter(([name]) => name === 'knock').length;
    expect(knocks()).toBe(1);
    Object.assign(near.rescue.flight, { pass: null, next: 0, kindness: 2 });
    const before = knocks();
    while (!near.rescue.flight.guard.lamp) near.on(FRAME);
    const lamp = knocks();
    near.on(4);
    expect(near.rescue.flight.guard.lamp).toBe(true);
    expect(lamp - before).toBeLessThanOrEqual(1);
    expect(knocks()).toBe(lamp);
  });
});
