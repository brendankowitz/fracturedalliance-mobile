import { expect, it } from 'vitest';
import type { Point } from '@game/board';
import { newGame } from '@game/newGame';
import type { Shot } from '@game/state';
import type { Lights } from './Lights';
import { drawShots, tintOf } from './shots';

const shot = (kind: Shot['kind'], side: Shot['side'], age: number): Shot => ({ kind, side, age, life: 4, from: { x: 0, y: 0 }, to: { x: 100, y: -40 }, sky: true, damage: 1, target: 1 });

it('draws every shot on its way from the barrel to whatever it is fired at, in the colour of its side', () => {
  const [colony] = newGame('1', 1).rocks, beams: { to: Point; tint: number }[] = [], heads: number[] = [];
  const above = { beam: (_from: Point, to: Point, _wide: number, tint: number) => { beams.push({ to, tint }); }, spot: (x: number) => { heads.push(x); } } as unknown as Lights;
  colony.shots.push(shot('turret', 'us', 1), shot('slug', 'hollum', 0));
  drawShots(colony, 1, above);
  expect(beams).toContainEqual({ to: { x: 50, y: -20 }, tint: tintOf('turret', 'us') });
  expect(beams).toContainEqual({ to: { x: 25, y: -10 }, tint: tintOf('slug', 'hollum') });
  expect(tintOf('turret', 'us')).not.toBe(tintOf('turret', 'hollum'));
  // Only a slug has a head that shines.
  expect(heads).toEqual([25]);
});
