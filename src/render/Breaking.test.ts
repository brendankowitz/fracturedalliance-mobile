import { Container, Texture, type Renderer } from 'pixi.js';
import { beforeEach, expect, it } from 'vitest';
import type { Art } from './art';
import { BREAKS, Breaking } from './Breaking';
import type { Effects } from './Effects';
import type { RockPicture } from './Rock';
import { Shards } from './Shards';

/** Every picture that the renderer was asked to make, and whether it still lies in memory. */
let made: { kept: boolean }[] = [];
const renderer = {
  generateTexture: () => {
    const texture = new Texture(), picture = { kept: true };
    texture.destroy = () => { picture.kept = false; };
    made.push(picture);
    return texture;
  },
} as unknown as Renderer;
const art = { glow: Texture.WHITE, still: () => Texture.WHITE, later: () => new Promise(() => undefined) } as unknown as Art;
const effects = { boom: () => undefined } as unknown as Effects;
function rock(): RockPicture {
  const it = { view: new Container(), ground: Texture.WHITE, spots: new Map(), shards: null as Shards | null, split: () => new Shards(art, renderer, Texture.WHITE), shatter: (shards: Shards) => { it.shards = shards; } };
  return it as unknown as RockPicture;
}
/** One frame, and how many pictures were made in it. */
const during = (frame: () => void): number => { const before = made.length; frame(); return made.length - before; };
const AT = { x: 0, y: 0 };
beforeEach(() => { made = []; });

it('makes the pictures of a crash one a frame, so that nothing is left to make when they touch', () => {
  const breaking = new Breaking(art, renderer, rock());
  expect(made).toHaveLength(0);
  for (let n = 0; n < 60; n += 1) {
    if (n === 30) breaking.aim(AT);
    expect(during(() => { breaking.prepare(); })).toBeLessThanOrEqual(1);
  }
  expect(made.length).toBeGreaterThan(20);
  expect(during(() => { breaking.meet(true); for (let since = 0; since < 6; since += 0.1) breaking.draw(since, 0.1, AT, effects); })).toBe(0);
  breaking.destroy();
  expect(made.filter(({ kept }) => kept)).toEqual([]);
});
it('finishes them in time on a slow phone, or when the game was opened in the middle of a crash', () => {
  for (const frames of [0, 3, 12]) {
    const broken = rock(), breaking = new Breaking(art, renderer, broken);
    for (let n = 0; n < frames; n += 1) breaking.prepare();
    breaking.aim(AT);
    // The cracks have to be there at once.
    expect(during(() => { breaking.meet(true); })).toBeLessThanOrEqual(2);
    for (let since = 0; since < BREAKS; since += 0.1) expect(during(() => { breaking.draw(since, 0.1, AT, effects); })).toBeLessThanOrEqual(1);
    expect(broken.shards).toBeNull();
    breaking.draw(BREAKS + 0.1, 0.1, AT, effects);
    expect(broken.shards).not.toBeNull();
    expect(during(() => { breaking.draw(3, 0.1, AT, effects); })).toBe(0);
    breaking.destroy();
  }
});
it('leaves nothing behind when the run ends before they touch, and makes no pieces of a rock that holds', () => {
  const early = new Breaking(art, renderer, rock());
  for (let n = 0; n < 9; n += 1) early.prepare();
  early.destroy();
  expect(made.filter(({ kept }) => kept)).toEqual([]);
  const target = rock(), holds = new Breaking(art, renderer, target);
  holds.aim(AT);
  made = [];
  holds.meet(false);
  for (let since = 0; since < 6; since += 0.1) holds.draw(since, 0.1, AT, effects);
  // Light in the cracks, and dust.
  expect(made).toHaveLength(6);
  expect(target.shards).toBeNull();
});
