import { expect, it } from 'vitest';
import { cos, headingOf, sin } from './angle';

it('agrees with the browser to within the last digits', () => {
  let worst = 0;
  for (let n = -20_000; n <= 20_000; n += 1) {
    const angle = n * 0.0317, x = Math.cos(angle) * (1 + (Math.abs(n) % 97)), y = Math.sin(angle) * (1 + (Math.abs(n) % 97));
    worst = Math.max(worst, Math.abs(sin(angle) - Math.sin(angle)), Math.abs(cos(angle) - Math.cos(angle)), Math.abs(headingOf(y, x) - Math.atan2(y, x)));
  }
  expect(worst).toBeLessThan(1e-15);
});
it('points along the axes exactly', () => {
  expect([headingOf(0, 5), headingOf(5, 0), headingOf(0, -5), headingOf(-5, 0), headingOf(0, 0)]).toEqual([0, Math.PI / 2, Math.PI, -Math.PI / 2, 0]);
});
