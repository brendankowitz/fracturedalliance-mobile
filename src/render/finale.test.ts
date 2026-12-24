import { afterEach, expect, it, vi } from 'vitest';
import { Container, Texture, type Application } from 'pixi.js';
import type { EndingId } from '../story/endings';
import type { Art } from './art';
import { Finale } from './Finale';
import { motion } from './motion';

vi.mock('./Shards', async (original) => ({ ...await original<typeof import('./Shards')>(), cutOut: () => { const cut = new Container(); return Object.assign(cut, { texture: Texture.WHITE }); } }));
const ART = { still: () => Texture.WHITE, later: () => Promise.resolve(Texture.WHITE), turning: () => [Texture.WHITE], glow: Texture.WHITE } as unknown as Art;
afterEach(() => { motion.calm = false; });

const placed = (view: Container): number[] => [view.x, view.y, view.rotation, ...view.children.flatMap(placed)].map((n) => Math.round(n * 100) / 100);
/** Where everything is once the light is up, and half a minute later. */
async function twice(how: EndingId): Promise<readonly [number[], number[]]> {
  const stage = new Container(), finale = new Finale({ stage, renderer: {}, screen: { width: 390, height: 844 } } as unknown as Application, ART, how);
  await Promise.resolve();
  finale.update(3);
  const early = placed(stage);
  finale.update(30);
  return [early, placed(stage)];
}
it.each(['ram', 'tell', 'sell'] as const)('keeps everything in its place with less movement: %s', async (how) => {
  const [first, later] = await twice(how);
  expect(later).not.toEqual(first);
  motion.calm = true;
  const [early, late] = await twice(how);
  expect(late).toEqual(early);
});
