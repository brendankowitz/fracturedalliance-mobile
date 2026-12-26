import { expect, it } from 'vitest';
import { advance, crossing, HOT, isStraight, newApproach, offOf, offsetOf, pressed, restOf, SIDE, type Approach, type Mood } from './model';

const DT = 1 / 60;
type Pilot = (a: Approach) => void;
/** Flies until everything lies still, or for four minutes. */
function fly(mood: Mood, pilot: Pilot): Approach {
  const a = newApproach(mood);
  for (let n = 0; n < 60 * 240 && a.phase !== 'resting'; n += 1) { pilot(a); advance(a, DT); }
  return a;
}
/** Steers, holds back for boats and before they meet, and lets the seam rest whenever it says so. */
const careful: Pilot = (a) => {
  a.aim = Math.max(-SIDE, Math.min(SIDE, a.theirs + a.theirDrift * 1.5));
  a.held = crossing(a) !== undefined || (a.gap < 120 && a.speed > 8);
  a.pushing = a.phase === 'pressing' && (a.pushing ? a.heat < HOT + 0.1 : a.heat < 0.2);
};
/** Never lets go of anything. */
const careless: Pilot = (a) => { a.aim = -SIDE; a.pushing = a.phase === 'pressing'; };

it.each(['asked', 'pushed'] as const)('%s: a steady hand brings them together straight, and nothing of ours falls', (mood) => {
  const a = fly(mood, careful);
  expect(a.phase).toBe('resting');
  expect(isStraight(a)).toBe(true);
  expect(a.landed).toMatchObject({ ours: 0, theirs: mood === 'asked' ? 0 : 1 });
  expect(a.boats.every(({ state }) => state === 'over')).toBe(true);
});
it.each(['asked', 'pushed'] as const)('%s: fast and crooked costs both sides, but they always arrive', (mood) => {
  const a = fly(mood, careless);
  expect(a.phase).toBe('resting');
  expect(a.landed?.ours).toBeGreaterThan(2);
  expect(Math.abs(offOf(a))).toBeLessThan(40);
});
it('takes 30 to 75 seconds until they touch, however it is flown', () => {
  for (const mood of ['asked', 'pushed'] as const) for (const pilot of [careful, (a: Approach) => { a.held = crossing(a) === undefined; }]) {
    const a = newApproach(mood);
    while (a.phase === 'closing') { pilot(a); advance(a, DT); }
    expect(a.age).toBeGreaterThan(28);
    expect(a.age).toBeLessThan(75);
  }
});
it('a boat that finds us too near turns round, and nobody is hurt', () => {
  const a = fly('asked', (b) => { b.held = false; });
  expect(a.boats.map(({ state }) => state)).toEqual(['back', 'back', 'back']);
});
it('there is time to hold back after a boat has set out, and then we stand still', () => {
  let since = 0;
  const a = fly('asked', (b) => { since = crossing(b) === undefined ? 0 : since + DT; b.held = since > 1; if (since > 5) expect(b.speed).toBeLessThan(3); });
  expect(a.boats.every(({ state }) => state === 'over')).toBe(true);
});
it('only moves while it is pushed, and never slides back', () => {
  const a = newApproach('pushed');
  while (a.phase === 'closing') advance(a, DT);
  for (let n = 0; n < 60 * 30; n += 1) advance(a, DT);
  expect(a.worked).toBe(0);
  a.pushing = true;
  for (let n = 0; n < 60 * 3; n += 1) advance(a, DT);
  a.pushing = false;
  for (let n = 0; n < 60 * 2; n += 1) advance(a, DT);
  const { worked } = a;
  expect(worked).toBeGreaterThan(0.1);
  for (let n = 0; n < 60 * 60; n += 1) advance(a, DT);
  expect(a.worked).toBeCloseTo(worked, 2);
  expect(a.heat).toBe(0);
  expect(a.phase).toBe('pressing');
});
it('says that it is hot for a good second before that costs anything', () => {
  const a = newApproach('pushed');
  while (a.phase === 'closing') advance(a, DT);
  a.pushing = true;
  let hot = 0;
  while (a.burnt === 0) { advance(a, DT); if (a.heat >= HOT) hot += DT; }
  expect(hot).toBeGreaterThan(2);
  const { burnt, landed } = fly('pushed', careless);
  expect(burnt).toBeGreaterThan(1);
  expect(burnt).toBeLessThan(5);
  expect(landed?.theirs).toBeGreaterThan(1 + (landed?.ours ?? 0) - burnt);
});
it.each(['asked', 'pushed'] as const)('%s: nothing jumps when they touch, however crooked', (mood) => {
  const a = newApproach(mood);
  let before = offsetOf(a);
  for (let n = 0; n < 60 * 240 && a.phase !== 'resting'; n += 1) {
    careless(a);
    advance(a, DT);
    const now = offsetOf(a);
    // Long after the swing to the side, which is meant to be seen.
    if (a.gap < 40) expect(Math.abs(now.x - before.x) + Math.abs(now.y - before.y)).toBeLessThan(0.75);
    before = now;
  }
  const rest = restOf(a);
  expect(pressed(a)).toBe(1);
  expect(Math.abs(before.x - rest.x)).toBeLessThan(0.5);
});
