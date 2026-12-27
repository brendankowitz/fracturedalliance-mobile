import { expect, it } from 'vitest';
import type { Point } from '@game/board';
import { placeOf, wayBetween, type Piece } from '@game/pieces';
import type { GameState } from '@game/state';
import { fitAll, rockAt } from './pieces';

const piece = (rock: number, x: number, y: number): Piece => ({ rock, who: 'grund', how: 'asked', at: { x, y }, carts: [] });
/** As much of a game as these questions need. */
const lying = (...pieces: Piece[]): GameState => ({ joining: { pieces } }) as unknown as GameState;

it('knows nothing of a place while rocks lie alone', () => {
  expect(placeOf(lying(), 0)).toBeNull();
  expect(wayBetween(lying(), 0, 4)).toBeNull();
});
it('finds the way between any two of three, and which of them a finger means', () => {
  const all = [piece(4, 246, -154), piece(7, -246, -154)], state = lying(...all), means = (p: Point): number => rockAt(all, p);
  expect(wayBetween(state, 4, 7)).toEqual({ x: -492, y: 0 });
  expect(wayBetween(state, 4, 0)).toEqual({ x: -246, y: 154 });
  expect(wayBetween(state, 4, 5)).toBeNull();
  expect([means({ x: 10, y: 20 }), means({ x: 200, y: -120 }), means({ x: -260, y: -200 })]).toEqual([0, 4, 7]);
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
