/**
 * The rock's 6 x 6 cells and where they lie. Ground units are the flat plane seen from straight above,
 * turned 45 degrees; the picture squashes y by FLAT. Headings are always angles on the ground plane.
 */
import type { Seam } from './content';
import { createRng } from './rng';

export const SIZE = 6;
export const CELLS = SIZE * SIZE;
/** Ground distance between the middles of two neighbouring cells. */
export const CELL = 32 * Math.SQRT2;
/** Height of a ground unit in the picture, for a width of 1. */
export const FLAT = 0.625;
export const TAU = Math.PI * 2;

export interface Point { x: number; y: number }

export const cellOf = (i: number, j: number): number => i + j * SIZE;
export const column = (cell: number): number => cell % SIZE;
export const row = (cell: number): number => Math.floor(cell / SIZE);

export function ground(cell: number): Point {
  const i = column(cell), j = row(cell);
  return { x: (i - j) * 32, y: (i + j - SIZE + 1) * 32 };
}

/** The cell under a point of the picture, measured from the middle of the board. */
export function cellAt(x: number, y: number): number | null {
  const a = x / 32, b = y / (32 * FLAT) + SIZE - 1;
  const i = Math.round((a + b) / 2), j = Math.round((b - a) / 2);
  return i < 0 || j < 0 || i >= SIZE || j >= SIZE ? null : cellOf(i, j);
}

export function touches(a: number, b: number): boolean {
  return a !== b && Math.abs(column(a) - column(b)) <= 1 && Math.abs(row(a) - row(b)) <= 1;
}

export function neighbours(cell: number): number[] {
  const list: number[] = [];
  for (let other = 0; other < CELLS; other += 1) if (touches(cell, other)) list.push(other);
  return list;
}

export function distance(a: Point, b: Point): number {
  const x = a.x - b.x, y = a.y - b.y;
  return Math.sqrt(x * x + y * y);
}

/** The short way round from one heading to another, from -PI to PI. */
export function turnBetween(from: number, to: number): number {
  const d = (to - from) % TAU;
  return d > Math.PI ? d - TAU : d < -Math.PI ? d + TAU : d;
}

export interface Site {
  /** What lies in each cell. */
  readonly seams: readonly (Seam | null)[];
  /** Craters, where nothing can stand: the ones modelled into the rock, and any made since. */
  readonly craters: readonly number[];
}

export const COMMAND_CELL = cellOf(2, 2);
/** The only places for engines, each above one of the three bells that Helion sank into Anvil: left, middle and right. */
export const ENGINE_CELLS: readonly number[] = [cellOf(2, 5), cellOf(5, 5), cellOf(5, 2)];
export const CRATERS: readonly number[] = [cellOf(0, 0), cellOf(5, 0), cellOf(1, 4)];
const DEPOSITS: readonly Seam[] = ['greyline', 'greyline', 'ember', 'ember', 'verdite', 'verdite', 'nightglass', 'ice', 'ice'];

/** What a richer rock has more of. */
const DEARER: readonly Seam[] = ['nightglass', 'verdite', 'verdite'];

/** Free ground that a refinery could use to reach two mines. */
export function goodCorners(seams: readonly (Seam | null)[], craters = CRATERS): number[] {
  const list: number[] = [];
  for (let cell = 0; cell < CELLS; cell += 1) {
    if (seams[cell] !== null || craters.includes(cell) || cell === COMMAND_CELL) continue;
    if (neighbours(cell).filter((n) => seams[n] !== null && seams[n] !== 'ice').length >= 2) list.push(cell);
  }
  return list;
}

/** Deals a rock, with at least three good refinery corners. The usual one has ice and two seams of most ores. */
export function dealSite(seed: number, { craters = CRATERS, deposits = DEPOSITS, moreIce = 0, moreOre = 0 }: { readonly craters?: readonly number[]; readonly deposits?: readonly Seam[]; readonly moreIce?: number; readonly moreOre?: number } = {}): Site {
  const rng = createRng(seed), buried = [...deposits, ...new Array<Seam>(moreIce).fill('ice'), ...DEARER.slice(0, moreOre)];
  for (;;) {
    const free = Array.from({ length: CELLS }, (_, cell) => cell)
      .filter((cell) => !craters.includes(cell) && cell !== COMMAND_CELL);
    const seams = new Array<Seam | null>(CELLS).fill(null);
    for (const seam of buried) {
      const [cell] = free.splice(Math.floor(rng.next() * free.length), 1);
      if (cell !== undefined) seams[cell] = seam;
    }
    if (goodCorners(seams, craters).length >= 3) return { seams, craters };
  }
}
