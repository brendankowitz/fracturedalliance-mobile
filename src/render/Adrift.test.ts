import { beforeEach, expect, it, vi } from 'vitest';
import { Container, Texture, TextureSource, type Application } from 'pixi.js';
import { newRescue, type Rescue } from '@game/rescue';
import { Adrift } from './Adrift';
import type { Art } from './art';

const picture = (): Texture => new Texture({ source: new TextureSource({ width: 200, height: 150 }) });
const generateTexture = vi.fn(picture);
beforeEach(() => { generateTexture.mockClear(); });

/** The flight on a canvas that nobody sees. */
async function adrift(half: Promise<Texture>): Promise<{ readonly flight: Adrift; readonly world: Container }> {
  const stage = new Container(), app = { stage, screen: { width: 390, height: 844 }, renderer: { generateTexture } } as unknown as Application;
  const art = { still: () => Texture.WHITE, glow: Texture.WHITE, flame: [Texture.WHITE], boom: [], smoke: [], debris: [], turning: () => [Texture.WHITE], later: (name: string) => (name === 'half-boat' ? half : Promise.reject(new Error('No signal'))) } as unknown as Art;
  const flight = new Adrift(app, art);
  await new Promise((done) => { setTimeout(done, 0); });
  return { flight, world: stage.children[0]?.children[1] as Container };
}
/** The wreck a moment after the last shot. */
function burst(): Rescue {
  const r = newRescue(3, 0);
  Object.assign(r, { phase: 'away', since: 6, fired: 5, shots: 4 });
  return r;
}
const pieces = ({ children }: Container, made: readonly Texture[]): Container[] => children.filter((child) => 'texture' in child && made.includes(child.texture as Texture));
const madeSoFar = (): Texture[] => generateTexture.mock.results.map(({ value }) => value as Texture);

it('cuts the wreck up again when the graphics were gone', async () => {
  const { flight, world } = await adrift(Promise.resolve(picture())), first = madeSoFar();
  flight.draw(burst(), 1 / 60, null);
  expect(pieces(world, first).filter(({ visible }) => visible)).toHaveLength(5);
  flight.restored();
  flight.draw(burst(), 1 / 60, null);
  expect(pieces(world, first)).toHaveLength(0);
  expect(pieces(world, madeSoFar().slice(5)).filter(({ visible }) => visible)).toHaveLength(5);
  expect(first.every(({ destroyed }) => destroyed)).toBe(true);
});
