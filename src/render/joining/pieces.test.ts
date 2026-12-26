import { afterEach, expect, it } from 'vitest';
import { fitAll, joined, placeOf, rockAt, wayBetween, type Piece } from './pieces';

const piece = (rock: number, x: number, y: number): Piece => ({ rock, mood: 'asked', at: { x, y }, look: 'home', sent: [] });
afterEach(() => { joined.now = []; });

it('knows nothing of a place while rocks lie alone', () => {
  expect(placeOf(0)).toBeNull();
  expect(wayBetween(0, 4)).toBeNull();
});
it('finds the way between any two of three, and which of them a finger means', () => {
  joined.now = [piece(4, 246, -154), piece(7, -246, -154)];
  expect(wayBetween(4, 7)).toEqual({ x: -492, y: 0 });
  expect(wayBetween(4, 0)).toEqual({ x: -246, y: 154 });
  expect(wayBetween(4, 5)).toBeNull();
  expect([rockAt({ x: 10, y: 20 }), rockAt({ x: 200, y: -120 }), rockAt({ x: -260, y: -200 })]).toEqual([0, 4, 7]);
});
it.each([[390, 844, 146, 325], [360, 640, 146, 294]])('gets all of them on a screen of %i by %i', (width, height, top, bottom) => {
  for (const ats of [[{ x: 246, y: -154 }], [{ x: 246, y: -154 }, { x: -246, y: -154 }]]) {
    const { scale, x, y } = fitAll(ats, width, height, top, bottom);
    for (const at of [{ x: 0, y: 0 }, ...ats]) {
      expect(x + (at.x - 200) * scale).toBeGreaterThanOrEqual(0);
      expect(x + (at.x + 200) * scale).toBeLessThanOrEqual(width);
      expect(y + (at.y - 180) * scale).toBeGreaterThanOrEqual(top - 1);
      expect(y + (at.y + 110) * scale).toBeLessThanOrEqual(height - bottom);
    }
  }
});
