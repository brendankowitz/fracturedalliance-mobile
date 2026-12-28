import type { Application } from 'pixi.js';
import { Container, Texture } from 'pixi.js';
import { expect, it, vi } from 'vitest';
import type { Art } from '../art';
import { TELLINGS } from './tellings';
import { Told } from './Told';

const app = { stage: new Container(), screen: { width: 390, height: 844 } } as unknown as Application;
const art = { later: () => Promise.resolve(), still: () => Texture.EMPTY } as unknown as Art;

it('has failed, and has not begun, when its first picture cannot be drawn', async () => {
  const complain = vi.spyOn(console, 'error').mockReturnValue(undefined);
  const draw = vi.spyOn(TELLINGS.halls, 'draw').mockReturnValue({ view: new Container(), sky: 'sky-home', middle: 0.5, draw: () => { throw new Error('No picture'); }, destroy: () => undefined });
  const told = new Told(app, art, 'halls', () => undefined);
  await vi.waitFor(() => { expect(told.failed).toBe(true); });
  // Whoever waits for it goes on at once, instead of for a scene that stands still.
  expect([told.age, told.done]).toEqual([null, false]);
  told.update(0.1);
  expect(told.age).toBeNull();
  expect(complain).toHaveBeenCalled();
  draw.mockRestore();
  complain.mockRestore();
});
