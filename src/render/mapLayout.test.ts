import { describe, expect, it } from 'vitest';
import type { BeltRock } from '@game/belt';
import { newGame } from '@game/newGame';
import { SHAPES } from '@game/shapes';
import { CARD, boxFor, boxOver, gapTo, layWords, onMap, scaleOf, sizeOf, SOLID, wordRoom, type Area, type Box, type Wish } from './mapLayout';

/** The smallest phone, with the panels of the map view. */
const WIDE = 360, HIGH = 640, TOP = 100, BOTTOM = 186, FULL = boxFor(WIDE, HIGH, TOP, BOTTOM);
const covers = (a: Area, b: Area): boolean => Math.abs(a.x - b.x) * 2 < a.width + b.width - 0.01 && Math.abs(a.y - b.y) * 2 < a.height + b.height - 0.01;
/** Every rock known, by its name with its ores under it, a raid on Anvil, and raiders beside it. */
function wishes(map: readonly BeltRock[], box: Box): Wish[] {
  const scale = scaleOf(box), home = onMap(box, map[0] ?? { x: 0, y: 0 });
  return [
    { near: home, clear: 50 * scale, width: 118, height: 19, first: 'above' }, { near: { x: home.x + 40, y: home.y - 30 }, clear: 30, width: 126, height: 18, first: 'above' },
    ...map.filter(({ look }) => look !== 'map-wreck').map((rock): Wish => ({ near: onMap(box, rock), clear: sizeOf(rock.look) * scale * 0.5 + 3, width: rock.name.length * 8.5 + 16 + (rock.rich.length + Number(rock.ice)) * 19, height: 18, first: 'below' })),
  ];
}

describe('the words on the map', () => {
  it.each(SHAPES)('never cover one another or a rock, in a belt of the shape %s, with a raid and an ambush', (shape) => {
    const bad: string[] = [];
    let words = 0, away = 0;
    for (const [wide, high] of [[360, 640], [390, 844]] as const) for (const contract of ['3a', '6'] as const) for (let seed = 1, met = 0; met < 12; seed += 1) {
      const { belt } = newGame(contract, seed);
      if (belt.shape !== shape) continue;
      met += 1;
      const box = boxFor(wide, high, TOP, BOTTOM), bottom = high - BOTTOM, all = wishes(belt.map, box);
      const rocks = belt.map.map((rock): Area => { const wide = sizeOf(rock.look) * scaleOf(box) * SOLID; return { ...onMap(box, rock), width: wide, height: wide }; });
      const places = layWords(all, rocks, { width: wide, top: TOP, bottom }).map((at, n): Area => ({ ...at, width: all[n]?.width ?? 0, height: all[n]?.height ?? 0 })), at = `${contract}, seed ${seed}, ${wide}`;
      places.forEach((one, n) => {
        for (const other of [...places.slice(n + 1), ...rocks]) if (covers(one, other)) bad.push(`${at}: ${n}`);
        expect(one.x - one.width / 2).toBeGreaterThanOrEqual(0);
        expect(one.x + one.width / 2).toBeLessThanOrEqual(wide);
        expect(one.y - one.height / 2).toBeGreaterThanOrEqual(TOP);
        expect(one.y + one.height / 2).toBeLessThanOrEqual(bottom);
      });
      // A name that is moved has a line to its rock. Only in the fullest belts may that be long, and seldom there.
      all.forEach(({ near, clear }, n) => { const place = places[n]; if (place !== undefined && gapTo(place, near) > clear + 90) away += 1; });
      words += all.length;
    }
    expect(bad.join('; ')).toBe('');
    expect(away / words).toBeLessThan(0.02);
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

it('puts no warning where the card lies while a rock is in hand', () => {
  const edges = { top: TOP, bottom: HIGH - BOTTOM }, room = wordRoom(WIDE, edges, CARD), near = { x: 180, y: HIGH - BOTTOM - 20 };
  expect(wordRoom(WIDE, edges, 0).bottom).toBe(edges.bottom);
  const [place] = layWords([{ near, clear: 36, width: 118, height: 19, first: 'above' }], [], room);
  expect((place?.y ?? 999) + 9.5).toBeLessThanOrEqual(HIGH - BOTTOM - 135);
});

it('never folds the map to nothing on a very short screen', () => {
  const box = boxOver(boxFor(360, 520, TOP, BOTTOM), [{ x: 50, y: 118 }, { x: 50, y: 40 }]);
  expect(onMap(box, { x: 50, y: 118 }).y - onMap(box, { x: 50, y: 40 }).y).toBeGreaterThan(50);
  expect(onMap(box, { x: 50, y: 40 }).y).toBeGreaterThan(TOP);
});
