/** The rocks that have become one place with Anvil, and how to get all of them on the screen. There can be more than two. */
import { FLAT, type Point } from '@game/board';
import type { Ore } from '@game/content';
import type { Mood } from './model';

export interface Piece {
  readonly rock: number;
  readonly mood: Mood;
  /** Where the middle of it lies from the middle of Anvil. */
  readonly at: Point;
  /** The picture of its ground. */
  readonly look: string;
  /** Crates that set out for Anvil since the last frame. */
  readonly sent: Ore[];
}
/** Only ever set by the trial. The game knows nothing of joined rocks yet, and its saves have no word for them. */
export const joined: { now: readonly Piece[] } = { now: [] };

export const pieceOf = (rock: number): Piece | undefined => joined.now.find((piece) => piece.rock === rock);
/** Where a rock lies from Anvil, or null when it is no part of the place. */
export const placeOf = (rock: number): Point | null => (joined.now.length === 0 ? null : rock === 0 ? { x: 0, y: 0 } : pieceOf(rock)?.at ?? null);
/** From one rock to another, or null when they do not lie together. */
export function wayBetween(from: number, to: number): Point | null {
  const a = placeOf(from), b = placeOf(to);
  return a === null || b === null || from === to ? null : { x: b.x - a.x, y: b.y - a.y };
}
/** The rock that a finger means when all of them are on the screen. `p` is seen from Anvil. */
export function rockAt(p: Point): number {
  const far = ({ x, y }: Point): number => (x - p.x) ** 2 + ((y - p.y) / FLAT) ** 2;
  return joined.now.reduce((best, { rock, at }) => (far(at) < far(best.at) ? { rock, at } : best), { rock: 0, at: { x: 0, y: 0 } }).rock;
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
