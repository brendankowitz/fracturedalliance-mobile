import { describe, expect, it } from 'vitest';
import type { Point } from '@game/board';
import { newGame } from '@game/newGame';
import { SHAPES } from '@game/shapes';
import { boxFor, boxOver, layWords, onMap, scaleOf, type Area, type Wish } from './mapLayout';

/** The smallest phone, with the panels of the map view. */
const WIDE = 360, HIGH = 640, TOP = 100, BOTTOM = 186, FULL = boxFor(WIDE, HIGH, TOP, BOTTOM), SCREEN = { width: WIDE, top: TOP, bottom: HIGH - BOTTOM };
const covers = (a: Area, b: Area): boolean => Math.abs(a.x - b.x) * 2 < a.width + b.width - 0.01 && Math.abs(a.y - b.y) * 2 < a.height + b.height - 0.01;
/** Every rock known by a long name with ores under it, a raid on Anvil, and raiders beside it. */
function wishes(map: readonly Point[], names: readonly string[], scale: number): Wish[] {
  const [home = { x: 0, y: 0 }] = map;
  return [
    ...map.map((near, n): Wish => ({ near, clear: 34 * scale, width: (names[n]?.length ?? 9) * 8.5 + 18, height: 36, first: 'below' })),
    { near: home, clear: 50 * scale, width: 118, height: 20, first: 'above' }, { near: { x: home.x + 40, y: home.y - 30 }, clear: 30, width: 126, height: 19, first: 'above' },
  ];
}

describe('the words on the map', () => {
  it.each(SHAPES)('never cover one another on a small phone, in a belt of the shape %s, with a raid and an ambush', (shape) => {
    for (const contract of ['3a', '6'] as const) for (let seed = 1, met = 0; met < 12; seed += 1) {
      const { belt } = newGame(contract, seed);
      if (belt.shape !== shape) continue;
      met += 1;
      const spots = belt.map.map((rock) => onMap(FULL, rock)), all = wishes(spots, belt.map.map(({ name }) => name), scaleOf(FULL));
      const places = layWords(all, [], SCREEN).map((at, n): Area => ({ ...at, width: all[n]?.width ?? 0, height: all[n]?.height ?? 0 }));
      places.forEach((one, n) => {
        for (const other of places.slice(n + 1)) expect(covers(one, other), `${contract}, seed ${seed}`).toBe(false);
        expect(one.x - one.width / 2).toBeGreaterThanOrEqual(0);
        expect(one.x + one.width / 2).toBeLessThanOrEqual(WIDE);
        expect(one.y - one.height / 2).toBeGreaterThanOrEqual(SCREEN.top);
        expect(one.y + one.height / 2).toBeLessThanOrEqual(SCREEN.bottom);
      });
    }
  });
});

it('keeps the rock in hand and the one it is reached from above the card, whichever they are', () => {
  for (let seed = 1; seed < 40; seed += 1) {
    const { belt: { map } } = newGame('3a', seed), [home] = map;
    if (home === undefined) continue;
    for (const rock of map) for (const held of [[rock], [rock, home]]) for (const one of held) {
      const { y } = onMap(boxOver(FULL, held), one);
      expect(y).toBeGreaterThan(TOP + 30);
      expect(y).toBeLessThan(HIGH - BOTTOM - 135 - 50);
    }
  }
});
