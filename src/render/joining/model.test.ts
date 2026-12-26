import { expect, it } from 'vitest';
import { advance, isStraight, newApproach, offOf, offsetOf, restOf, SIDE, type Approach, type Mood } from './model';

const DT = 1 / 60;
function fly(mood: Mood, pilot: (a: Approach) => void): Approach {
  const a = newApproach(mood);
  for (let n = 0; n < 60 * 200 && a.phase !== 'resting'; n += 1) { pilot(a); advance(a, DT); }
  return a;
}
const careful = (a: Approach): void => { a.aim = Math.max(-SIDE, Math.min(SIDE, a.theirs + a.theirDrift * 1.5)); a.held = a.gap < 260; };

it.each(['asked', 'pushed'] as const)('%s: a steady hand brings them together straight, and nothing of ours falls', (mood) => {
  const a = fly(mood, careful);
  expect(isStraight(a)).toBe(true);
  expect(a.landed).toMatchObject({ ours: 0, theirs: mood === 'asked' ? 0 : 2 });
});
it.each(['asked', 'pushed'] as const)('%s: fast and crooked costs both sides, but they always arrive', (mood) => {
  const a = fly(mood, (b) => { b.aim = -SIDE; });
  expect(a.phase).toBe('resting');
  expect(a.landed?.ours).toBeGreaterThan(2);
  expect(Math.abs(offOf(a))).toBeLessThan(40);
});
it('takes 30 to 60 seconds, however it is flown', () => {
  for (const pilot of [careful, (a: Approach) => { a.held = true; }]) {
    const a = newApproach('asked');
    while (a.phase === 'closing') { pilot(a); advance(a, DT); }
    expect(a.age).toBeGreaterThan(30);
    expect(a.age).toBeLessThan(62);
  }
});
it.each(['asked', 'pushed'] as const)('%s: nothing jumps when they touch, however crooked', (mood) => {
  const a = newApproach(mood);
  let before = offsetOf(a);
  while (a.phase !== 'resting') {
    a.aim = -SIDE;
    advance(a, DT);
    const now = offsetOf(a);
    // Long after the swing to the side, which is meant to be seen.
    if (a.gap < 40) expect(Math.abs(now.x - before.x) + Math.abs(now.y - before.y)).toBeLessThan(0.75);
    before = now;
  }
  const rest = restOf(a);
  expect(Math.abs(before.x - rest.x)).toBeLessThan(0.5);
});
