import { expect, it, vi } from 'vitest';
import { Stage } from './Stage';

const made = vi.hoisted(() => ({ destroyed: 0, load: (): Promise<unknown> => Promise.resolve({}) }));
vi.mock('pixi.js/unsafe-eval', () => ({}));
vi.mock('pixi.js', async (original) => {
  const pixi = await original<typeof import('pixi.js')>();
  return {
    ...pixi,
    Application: class {
      canvas = document.createElement('canvas');
      init = (): Promise<void> => Promise.resolve();
      destroy = (): void => { made.destroyed += 1; };
    },
  };
});
vi.mock('./art', async (original) => ({ ...await original<typeof import('./art')>(), loadArt: () => made.load() }));

it('lets go of the canvas when the art does not load', async () => {
  const host = document.createElement('div');
  made.load = () => Promise.reject(new Error('No signal'));
  await expect(Stage.create(host, () => undefined)).rejects.toThrow('No signal');
  expect(made.destroyed).toBe(1);
  expect(host.childElementCount).toBe(0);
});
