import { expect, it } from 'vitest';
import { FINENESS, Pace } from './pace';

/** Draws for so many seconds, and lists every change. `cost` is what a frame takes at a fineness. */
function draw(pace: Pace, seconds: number, cost: (fine: number) => number, start = 1): number[] {
  const seen = [start];
  for (let ms = 0; ms < seconds * 1000;) {
    const took = cost(seen.at(-1) ?? 1);
    ms += took;
    const next = pace.frame(took);
    if (next !== null) seen.push(next);
  }
  return seen;
}
/** A phone whose graphics chip is what holds it up. */
const filling = (ms: number) => (fine: number): number => Math.max(1000 / 60, ms * fine * fine);

it('leaves a phone alone that keeps up, or nearly', () => {
  expect(draw(new Pace(), 60, () => 1000 / 60)).toEqual([1]);
  expect(draw(new Pace(), 60, () => 20)).toEqual([1]);
});
it('gets coarser by steps, as far as it takes', () => {
  expect(draw(new Pace(), 10, filling(26))).toEqual([1, 0.8]);
  expect(draw(new Pace(), 10, filling(50))).toEqual([...FINENESS]);
});
it('does not mind a hitch, or an hour in a pocket', () => {
  let n = 0;
  expect(draw(new Pace(), 60, () => { n += 1; return n % 20 === 0 ? 120 : n % 500 === 0 ? 3_600_000 : 1000 / 60; })).toEqual([1]);
});
it('goes back when coarser is no faster, and tries only once more', () => {
  // As when an iPhone that saves its battery draws 30 times a second, whatever there is to draw.
  expect(draw(new Pace(), 600, () => 1000 / 30)).toEqual([1, 0.8, 1, 0.8, 1]);
});
it('is not misled by a raid that begins just as it gets coarser', () => {
  const pace = new Pace();
  let raid = false;
  const seen = draw(pace, 120, (fine) => { raid ||= fine < 1; return filling(raid ? 60 : 30)(fine); });
  expect(seen.slice(0, 3)).toEqual([1, 0.8, 1]);
  expect(seen.at(-1)).toBe(0.65);
});
it('gets finer again when the trouble has passed', () => {
  const pace = new Pace();
  expect(draw(pace, 5, filling(26))).toEqual([1, 0.8]);
  expect(draw(pace, 60, () => 1000 / 60, 0.8)).toEqual([0.8, 1]);
});
it('still gets finer after coarser has twice been no help, once the trouble has passed', () => {
  const pace = new Pace();
  // The first step helps, and the next one does not.
  expect(draw(pace, 600, (fine) => (fine === 1 ? 50 : 30))).toEqual([1, 0.8, 0.65, 0.8, 0.65, 0.8]);
  expect(draw(pace, 60, () => 1000 / 60, 0.8)).toEqual([0.8, 1]);
});
it('tries again when a battle makes it much slower than when coarser was no help', () => {
  const pace = new Pace();
  expect(draw(pace, 60, () => 1000 / 30)).toEqual([1, 0.8, 1, 0.8, 1]);
  expect(draw(pace, 60, filling(60))).toContain(0.8);
});
it('does not go to and fro for long', () => {
  expect(draw(new Pace(), 1800, filling(26))).toEqual([1, 0.8, 1, 0.8]);
});
