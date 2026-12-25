import { afterEach, expect, it, vi } from 'vitest';
import { Container, Texture, type Application } from 'pixi.js';
import type { EndingId } from '../story/endings';
import type { Art } from './art';
import { Finale } from './Finale';
import { motion } from './motion';

/** Every picture that was cut out of a rock. */
const CUTS = vi.hoisted((): Texture[] => []);
vi.mock('./Shards', async (original) => ({ ...await original<typeof import('./Shards')>(), cutOut: () => { const texture = new Texture(); CUTS.push(texture); return Object.assign(new Container(), { texture }); } }));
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
it('throws away the pieces it has cut when it is over, and nothing that others still draw with', async () => {
  CUTS.length = 0;
  const finale = new Finale({ stage: new Container(), renderer: {}, screen: { width: 390, height: 844 } } as unknown as Application, ART, 'ram');
  await Promise.resolve();
  finale.update(1);
  expect(CUTS.length).toBeGreaterThan(4);
  finale.destroy();
  expect(CUTS.every(({ destroyed }) => destroyed)).toBe(true);
  expect(Texture.WHITE.destroyed).toBe(false);
});
