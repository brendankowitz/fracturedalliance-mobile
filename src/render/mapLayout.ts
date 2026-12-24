/** Where things go on the map: which part of the screen it has, and a place for every word, so that none covers another. */
import type { Point } from '@game/board';

/** The part of the screen that the belt is laid over, in pixels. */
export interface Box { readonly left: number; readonly top: number; readonly width: number; readonly height: number }
const SIDE_ROOM = 38, TOP_ROOM = 40, LOW_ROOM = 46;
/** How high the card under the map is, which covers its lower part while a rock is held. */
const CARD = 135;
/** What a rock needs above its middle and below it, for its ring, its name and its ores. */
const OVER = 40, UNDER = 72;

export const boxFor = (width: number, height: number, top: number, bottom: number): Box =>
  ({ left: SIDE_ROOM, top: top + TOP_ROOM, width: width - SIDE_ROOM * 2, height: Math.max(120, height - top - bottom - TOP_ROOM - LOW_ROOM) });
export const onMap = ({ left, top, width, height }: Box, { x, y }: Point): Point => ({ x: left + (x / 100) * width, y: top + (y / 140) * height });
export const offMap = ({ left, top, width, height }: Box, { x, y }: Point): Point => ({ x: ((x - left) / width) * 100, y: ((y - top) / height) * 140 });
/** Rocks are a little smaller where there is less room. */
export const scaleOf = ({ height }: Box): number => Math.max(0.72, Math.min(1.05, height / 440));

/** Moves the map up, and folds it together where it must, so that these rocks stay in sight above the card. */
export function boxOver(full: Box, held: readonly Point[]): Box {
  if (held.length === 0) return full;
  const ys = held.map(({ y }) => y), high = Math.min(...ys), low = Math.max(...ys), first = full.top - TOP_ROOM + OVER, last = full.top + full.height + LOW_ROOM - CARD - UNDER;
  const height = low === high ? full.height : Math.min(full.height, ((last - first) * 140) / (low - high));
  // No further up than the lower rock needs, and then never so far that the upper one leaves.
  return { ...full, height, top: Math.max(first - (high / 140) * height, Math.min(full.top, last - (low / 140) * height)) };
}

export interface Area { readonly x: number; readonly y: number; readonly width: number; readonly height: number }
const apart = (a: Area, b: Area): boolean => Math.abs(a.x - b.x) * 2 >= a.width + b.width || Math.abs(a.y - b.y) * 2 >= a.height + b.height;
/** Words that want a place near something. Whoever is first in the list chooses first. */
export interface Wish {
  readonly near: Point;
  /** How far from there the words must stay. */
  readonly clear: number;
  readonly width: number;
  readonly height: number;
  readonly first: 'above' | 'below';
}
const EDGE = 4, STEP = 6;
/** The middle of each one's place. They stay on the screen, off one another, and off the rocks if there is any way to. */
export function layWords(wishes: readonly Wish[], rocks: readonly Area[], screen: { readonly width: number; readonly top: number; readonly bottom: number }): Point[] {
  const taken: Area[] = [];
  return wishes.map(({ near, clear, width, height, first }) => {
    const up = first === 'above' ? -1 : 1, down = clear + height / 2, side = clear + width / 2;
    const spots: Point[] = [{ x: 0, y: up * down }, { x: 0, y: -up * down }, { x: side, y: 0 }, { x: -side, y: 0 }];
    // Then further and further out, all the way round.
    for (let more = STEP; more < 400; more += STEP) for (const [x, y] of [[0, up], [0, -up], [1, 0], [-1, 0], [0.7, up], [-0.7, up], [0.7, -up], [-0.7, -up]] as const) spots.push({ x: x * (side + more), y: y * (down + more) });
    const areas = spots.map(({ x, y }) => ({
      x: Math.max(width / 2 + EDGE, Math.min(screen.width - width / 2 - EDGE, near.x + x)), y: Math.max(screen.top + height / 2 + EDGE, Math.min(screen.bottom - height / 2 - EDGE, near.y + y)), width, height,
    }));
    const free = areas.filter((area) => taken.every((other) => apart(area, other)));
    // A rock may be written over only when everything within reach is full of rocks.
    const best = free.slice(0, 80).find((area) => rocks.every((rock) => apart(area, rock))) ?? free[0] ?? areas[0] ?? { ...near, width, height };
    taken.push(best);
    return { x: best.x, y: best.y };
  });
}

/** Where raiders wait for a freighter: at the middle of its way, and moved aside when that is too close to a rock for both rings. */
export function lurkAt(middle: Point, a: Point, b: Point, room: number): Point {
  const long = Math.hypot(b.x - a.x, b.y - a.y) || 1, x = -(b.y - a.y) / long, y = (b.x - a.x) / long;
  const near = (out: number): number => Math.min(...[a, b].map((rock) => Math.hypot(middle.x + x * out - rock.x, middle.y + y * out - rock.y)));
  let out = 0;
  while (near(out) < room && out < 90) out += 3;
  return { x: middle.x + x * out, y: middle.y + y * out };
}
