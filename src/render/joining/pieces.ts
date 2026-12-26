/** How to get all the rocks of one place on the screen, and which of them a finger means. */
import { FLAT, type Point } from '@game/board';
import type { Piece } from '@game/pieces';

/** The rock that a finger means when all of them are on the screen. `p` is seen from Anvil. */
export function rockAt(pieces: readonly Piece[], p: Point): number {
  const far = ({ x, y }: Point): number => (x - p.x) ** 2 + ((y - p.y) / FLAT) ** 2;
  return pieces.reduce((best, { rock, at }) => (far(at) < far(best.at) ? { rock, at } : best), { rock: 0, at: { x: 0, y: 0 } }).rock;
}

/** How far a rock reaches from its middle, down to where its keel gets thin. */
const REACH = { side: 206, up: 186, down: 176 } as const;
export interface Fit { readonly scale: number; /** Where on the screen the middle of Anvil comes to lie. */ readonly x: number; readonly y: number }
/** Everything between the panels at once, as large as it goes. */
export function fitAll(ats: readonly Point[], width: number, height: number, top: number, bottom: number): Fit {
  const xs = [0, ...ats.map(({ x }) => x)], ys = [0, ...ats.map(({ y }) => y)];
  const left = Math.min(...xs) - REACH.side, right = Math.max(...xs) + REACH.side, up = Math.min(...ys) - REACH.up, down = Math.max(...ys) + REACH.down, free = height - top - bottom;
  // Low screens may cut off some of the keel, which nobody needs to see.
  const scale = Math.min(width / (right - left), free / (down - up - 60)), high = Math.min(free, (down - up) * scale);
  return { scale, x: width / 2 - ((left + right) / 2) * scale, y: top + (free - high) / 2 - up * scale };
}
