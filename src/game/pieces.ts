/** The rocks that have become one place with Anvil, and what lies where. There can be more than two. Nothing is changed here, so every other rule may ask. */
import { cellOf, column, row, SIZE, type Point } from './board';
import type { Ore } from './content';
import type { Party } from './sides';
import type { GameState } from './state';

/** One on its way from their side to ours. */
export interface Cart { readonly ore: Ore; readonly crates: number; /** The tick it set out. */ readonly left: number }
export interface Piece {
  readonly rock: number;
  /** Whose it was, which is how it looks. */
  readonly who: Party;
  readonly how: 'asked' | 'pushed';
  /** Where the middle of it lies from the middle of Anvil, in the picture. */
  readonly at: Point;
  carts: readonly Cart[];
}

/** On which side of Anvil somebody's rock comes to lie, so that there is room for both: 1 is the right. */
export const sideOf = (who: Party): 1 | -1 => (who === 'hollum' ? -1 : 1);

export const pieceOf = ({ joining: { pieces } }: GameState, rock: number): Piece | undefined => pieces.find((piece) => piece.rock === rock);
/** Where a rock lies from Anvil, or null when it is no part of the place. */
export const placeOf = (state: GameState, rock: number): Point | null => (state.joining.pieces.length === 0 ? null : rock === 0 ? { x: 0, y: 0 } : pieceOf(state, rock)?.at ?? null);
/** From one rock to another, or null when they do not lie together. */
export function wayBetween(state: GameState, from: number, to: number): Point | null {
  const a = placeOf(state, from), b = placeOf(state, to);
  return a === null || b === null || from === to ? null : { x: b.x - a.x, y: b.y - a.y };
}
/** Whether somebody's rock has become a part of ours, so that nobody is left there to send ships. */
export const isPart = ({ joining: { pieces } }: GameState, who: string): boolean => pieces.some((piece) => piece.who === who);

/** Where the way across comes down on Anvil and on the other rock, when that lies to the right of us. */
const WAY = { ours: cellOf(4, 0), theirs: cellOf(4, SIZE - 1) } as const;
/** The corner of theirs that stands behind the highest part of our rim. Whatever was built there would seem to float over it. */
const BEHIND = [cellOf(0, SIZE - 1)] as const;
/** The same on the other side, where left is right. */
const turned = (cell: number): number => cellOf(row(cell), column(cell));
/** Ground that has to stay free for one that lies there. */
export const keptBy = ({ x }: Point): { readonly ours: readonly number[]; readonly theirs: readonly number[] } => {
  const side = (cell: number): number => (x < 0 ? turned(cell) : cell);
  return { ours: [side(WAY.ours)], theirs: [WAY.theirs, ...BEHIND].map(side) };
};
/** How deep a cell lies behind the edge where a rock and Anvil meet, from 0 on, for one that lies there. */
export function behindEdge({ x }: Point, cell: number, theirs: boolean): number { const n = x < 0 ? column(cell) : row(cell); return theirs ? SIZE - 1 - n : n; }
export function isKept({ joining: { pieces } }: GameState, rock: number, cell: number): boolean {
  return pieces.some(({ rock: other, at }) => { const { ours, theirs } = keptBy(at); return (rock === 0 && ours.includes(cell)) || (rock === other && theirs.includes(cell)); });
}
