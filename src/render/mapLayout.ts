/** Where things go on the map: which part of the screen it has, and a place for every word, so that none covers another. */
import type { MapArt } from './pictures';
import type { Point } from '@game/board';

/** The part of the screen that the belt is laid over, in pixels. */
export interface Box { readonly left: number; readonly top: number; readonly width: number; readonly height: number }
const SIDE_ROOM = 38, TOP_ROOM = 40, LOW_ROOM = 46;
/** How high the card under the map is, which covers its lower part while a rock is held, with two lines of news over it. */
export const CARD = 143;
/** And when it has more to say, as before a flight. */
export const TALL_CARD = 189;
/** What a rock needs above its middle and below it, for its ring, its name and its ores. */
const OVER = 40, UNDER = 72;
/** The least that the map is folded to. */
const LEAST = 120;

export const boxFor = (width: number, height: number, top: number, bottom: number): Box =>
  ({ left: SIDE_ROOM, top: top + TOP_ROOM, width: width - SIDE_ROOM * 2, height: Math.max(120, height - top - bottom - TOP_ROOM - LOW_ROOM) });
export const onMap = ({ left, top, width, height }: Box, { x, y }: Point): Point => ({ x: left + (x / 100) * width, y: top + (y / 140) * height });
export const offMap = ({ left, top, width, height }: Box, { x, y }: Point): Point => ({ x: ((x - left) / width) * 100, y: ((y - top) / height) * 140 });
/** Rocks are a little smaller where there is less room. */
export const scaleOf = ({ height }: Box): number => Math.max(0.72, Math.min(1.05, height / 440));

/** Moves the map up, and folds it together where it must, so that these rocks stay in sight above the card. */
export function boxOver(full: Box, held: readonly Point[], card = CARD): Box {
  if (held.length === 0) return full;
  const ys = held.map(({ y }) => y), high = Math.min(...ys), low = Math.max(...ys), first = full.top - TOP_ROOM + OVER, last = full.top + full.height + LOW_ROOM - card - UNDER;
  // Where there is no room for both, the upper one stays in sight, and the lower one goes under the card.
  const height = low === high ? full.height : Math.min(full.height, Math.max(LEAST, ((last - first) * 140) / (low - high)));
  // No further up than the lower rock needs, and then never so far that the upper one leaves.
  return { ...full, height, top: Math.max(first - (high / 140) * height, Math.min(full.top, last - (low / 140) * height)) };
}

/** How wide the picture of a rock is, and how much of that is rock. */
export const sizeOf = (look: MapArt): number => (look === 'map-core' ? 132 : look === 'map-tribunal' || look === 'map-harbour' ? 104 : look === 'map-anvil' || look === 'map-helion' ? 86 : look === 'map-wreck' ? 84 : look === 'map-kryll' || look === 'map-hollum' || look === 'map-grund' ? 82 : 68);
export const SOLID = 0.72;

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
/** Where words may be: the picture, without the part that a card of this height covers. */
export const wordRoom = (width: number, { top, bottom }: { readonly top: number; readonly bottom: number }, card: number): { readonly width: number; readonly top: number; readonly bottom: number } =>
  ({ width, top, bottom: bottom - card });
const EDGE = 4, STEP = 6, FAR = 400;
/** Further and further out from where words would like to be, all the way round. */
const ROUND = [[0, 1], [0, -1], [1, 0], [-1, 0], [0.7, 1], [-0.7, 1], [0.7, -1], [-0.7, -1]] as const;
/** The middle of each one's place. They stay on the screen, off one another, and off the rocks if there is any way to. */
export function layWords(wishes: readonly Wish[], rocks: readonly Area[], screen: { readonly width: number; readonly top: number; readonly bottom: number }): Point[] {
  const taken: Area[] = [];
  return wishes.map(({ near, clear, width, height, first }) => {
    const up = first === 'above' ? -1 : 1, down = clear + height / 2, side = clear + width / 2;
    let free: Area | null = null, best: Area | null = null;
    for (let more = 0; more < FAR && best === null; more += STEP) for (const [x, y] of ROUND) {
      const area = {
        x: Math.max(width / 2 + EDGE, Math.min(screen.width - width / 2 - EDGE, near.x + x * (side + more))),
        y: Math.max(screen.top + height / 2 + EDGE, Math.min(screen.bottom - height / 2 - EDGE, near.y + y * up * (down + more))), width, height,
      };
      if (!taken.every((other) => apart(area, other))) continue;
      free ??= area;
      if (rocks.every((rock) => apart(area, rock))) { best = area; break; }
    }
    const place = best ?? free ?? { ...near, width, height };
    taken.push(place);
    return { x: place.x, y: place.y };
  });
}
/** How far it is from the edge of some words to a point. */
export const gapTo = ({ x, y, width, height }: Area, to: Point): number => Math.hypot(Math.max(0, Math.abs(x - to.x) - width / 2), Math.max(0, Math.abs(y - to.y) - height / 2));

/** Where raiders wait for a freighter: at the middle of its way, and moved aside when that is too close to a rock for both rings. */
export function lurkAt(middle: Point, a: Point, b: Point, room: number): Point {
  const long = Math.hypot(b.x - a.x, b.y - a.y) || 1, x = -(b.y - a.y) / long, y = (b.x - a.x) / long;
  const near = (out: number): number => Math.min(...[a, b].map((rock) => Math.hypot(middle.x + x * out - rock.x, middle.y + y * out - rock.y)));
  let out = 0;
  while (near(out) < room && out < 90) out += 3;
  return { x: middle.x + x * out, y: middle.y + y * out };
}
