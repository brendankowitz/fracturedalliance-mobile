import { Texture, type Container } from 'pixi.js';
import { expect, it } from 'vitest';
import { cellOf } from '@game/board';
import { newBuilding, newColony } from '@game/state';
import type { Art } from './art';
import { RockPicture } from './Rock';

it('a gun on the rock beside ours kicks back when it fires, and settles again', () => {
  const art = { glow: Texture.WHITE, still: () => Texture.WHITE, later: () => new Promise(() => undefined), turning: () => [], strip: () => [], flame: [] } as unknown as Art;
  const colony = newColony(3, 'us', { seams: Array<null>(36).fill(null), craters: [] }, 4, 1), gun = newBuilding(77, 'turret', cellOf(1, 1), 9999);
  colony.buildings.push(gun);
  const rock = new RockPicture(art, colony, 'rival-grund'), heads = (): number[] => [...rock.view.children].flatMap((layer) => layer.children as Container[]).flatMap((stood) => stood.children).map(({ x, y }) => Math.hypot(x, y));
  rock.update(colony, 0.016);
  const still = heads();
  rock.fired(gun.id);
  rock.update(colony, 0.016);
  expect(heads()).not.toEqual(still);
  for (let n = 0; n < 30; n += 1) rock.update(colony, 0.016);
  expect(heads()).toEqual(still);
  // Not every rock has the gun.
  expect(() => { rock.fired(78); }).not.toThrow();
});
