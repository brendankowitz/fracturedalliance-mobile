/** A rock that was broken for good: four big pieces a little way apart, still glowing where they came from one another. */
import { Container, Graphics, Rectangle, Sprite, Texture, type Renderer } from 'pixi.js';
import type { Point } from '@game/board';
import { place, type Art } from './art';
import { motion } from './motion';

/** What a rock's picture may fill, buildings and all, about the middle of its board. */
export const FRAME = { x: -260, y: -250, wide: 520, high: 620 } as const;
export const frame = (): Rectangle => new Rectangle(FRAME.x, FRAME.y, FRAME.wide, FRAME.high);

/** A way from one point to another that no ruler drew. It is the same from both ends, so neighbours fit together. */
export function ragged(a: Point, b: Point, seed: number, deep = 4): Point[] {
  if (deep === 0) return [a];
  const chance = Math.sin(seed * 127.1 + 311.7) * 43758.5453, lean = (chance - Math.floor(chance) - 0.5) * 0.42;
  const middle = { x: (a.x + b.x) / 2 - (b.y - a.y) * lean, y: (a.y + b.y) / 2 + (b.x - a.x) * lean };
  return [...ragged(a, middle, seed * 2 + 1, deep - 1), ...ragged(middle, b, seed * 2 + 2, deep - 1)];
}
const inside = (p: Point, shape: readonly Point[]): boolean => shape.reduce((odd, a, n) => {
  const b = shape[(n + 1) % shape.length] ?? a;
  return a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x ? !odd : odd;
}, false);

/** Where the cracks meet, and the edge of the rock that each of them runs to, all in the picture of a rock. */
const HEART: Point = { x: 14, y: 52 }, ENDS: readonly Point[] = [{ x: -118, y: -190 }, { x: 262, y: -64 }, { x: 178, y: 262 }, { x: -262, y: 128 }];
/** The cracks, from the middle outwards and on into space. */
export const CRACKS: readonly (readonly Point[])[] = ENDS.map((end, n) => [...ragged(HEART, end, 31 + n * 17, 5), end, { x: HEART.x + (end.x - HEART.x) * 3, y: HEART.y + (end.y - HEART.y) * 3 }]);
interface Shard { readonly shape: readonly Point[]; readonly middle: Point; /** Which way it goes, and how it turns as it goes. */ readonly out: Point; readonly spin: number }
/** The back of the rock, its right side, its tail and its left side. */
export const SHARDS: readonly Shard[] = ([[{ x: 60, y: -120 }, { x: 0.22, y: -1 }, 0.5], [{ x: 150, y: 80 }, { x: 1, y: 0.12 }, 1], [{ x: 0, y: 200 }, { x: 0.05, y: 1 }, -0.4], [{ x: -140, y: -20 }, { x: -1, y: -0.1 }, -1]] as const)
  .map(([middle, out, spin], n) => ({ middle, out, spin, shape: [...CRACKS[n] ?? [], ...[...CRACKS[(n + 1) % CRACKS.length] ?? []].slice(1).reverse()] }));
const shardAt = (p: Point): number => Math.max(0, SHARDS.findIndex(({ shape }) => inside(p, shape)));

/** How far apart they come to rest, in steps of the board. */
export const GAP = 36;
/** Where each has drifted to by now. They never lie quite still. */
export function adrift(n: number, age: number, apart: number): Point & { readonly turn: number } {
  const { out, spin } = SHARDS[n] ?? { out: { x: 0, y: 0 }, spin: 0 }, sway = Math.sin(age * 0.45 + n * 1.9), far = apart * GAP * (1 + 0.14 * sway);
  return { x: out.x * far, y: out.y * far, turn: spin * apart * (0.035 + 0.008 * sway) };
}

/** Cuts something out of its surroundings for good. Drawing one small picture is far cheaper than masking a whole rock in every frame. */
export function cutOut(renderer: Renderer, target: Container, shape: readonly Point[]): Sprite {
  const xs = shape.map(({ x }) => x), ys = shape.map(({ y }) => y), left = Math.max(FRAME.x, Math.min(...xs)), top = Math.max(FRAME.y, Math.min(...ys));
  const box = new Rectangle(left, top, Math.min(FRAME.x + FRAME.wide, Math.max(...xs)) - left, Math.min(FRAME.y + FRAME.high, Math.max(...ys)) - top);
  const mask = new Graphics().poly([...shape]).fill(0xffffff), both = new Container();
  both.addChild(target, mask);
  target.mask = mask;
  const sprite = new Sprite(renderer.generateTexture({ target: both, frame: box, resolution: 2, antialias: true }));
  sprite.position.set(left, top);
  target.mask = null;
  both.removeChild(target);
  both.destroy({ children: true });
  return sprite;
}

/** Light along some cracks, as wide as they are deep, on the rock itself and not on the space around it. */
export function crackLight(renderer: Renderer, rock: Texture, cracks: readonly { readonly way: readonly Point[]; readonly wide: number }[]): Texture {
  const lines = new Graphics(), skin = place(new Sprite(rock), 'home'), both = new Container();
  for (const { way, wide } of cracks) for (const [width, color, alpha] of [[wide * 7, 0xff3a08, 0.3], [wide * 3.6, 0xff6a18, 0.75], [wide * 1.3, 0xffd890, 1]] as const) {
    way.forEach((p, n) => { if (n === 0) lines.moveTo(p.x, p.y); else lines.lineTo(p.x, p.y); });
    lines.stroke({ color, width, alpha, join: 'round', cap: 'round' });
  }
  lines.mask = skin;
  both.addChild(lines, skin);
  const light = renderer.generateTexture({ target: both, frame: frame(), resolution: 2 });
  both.destroy({ children: true });
  return light;
}

/** The first picture of each kind takes many times as long as the next, while the shaders for it are put together. So one of each is made, and thrown away, when nobody is steering yet. */
export function warmUp(renderer: Renderer, glow: Texture): void {
  const shape = [{ x: 0, y: 0 }, { x: 40, y: 0 }, { x: 0, y: 40 }], light = crackLight(renderer, glow, [{ way: shape, wide: 1 }]), whole = new Sprite(light), cut = cutOut(renderer, whole, shape), plain = renderer.generateTexture({ target: whole, frame: new Rectangle(0, 0, 40, 40) });
  for (const texture of [cut.texture, plain, light]) texture.destroy(true);
  cut.destroy();
  whole.destroy();
}

/** The ground of a broken rock. What stands on it is drawn by whoever has it, in the places that `carry` gives. */
export class Shards {
  readonly view = new Container();
  readonly #art: Art;
  readonly #renderer: Renderer;
  readonly #rock: Texture;
  readonly #core: readonly Sprite[];
  readonly #pieces: readonly { readonly view: Container; readonly ground: Sprite; readonly edge: Sprite }[];
  #light: Texture | null = null;
  #holes: { readonly texture: Texture; readonly at: readonly Point[] } = { texture: Texture.EMPTY, at: [] };
  /** The pieces whose ground, and whose glowing edge, has yet to be cut. */
  #grounds = SHARDS.map((_, n) => n);
  #edges = SHARDS.map((_, n) => n);
  #age = 0;
  #apart = 1;

  /** All of its pictures are still to be made, one with each `prepare`. */
  constructor(art: Art, renderer: Renderer, rock: Texture) {
    this.#art = art;
    this.#renderer = renderer;
    this.#rock = rock;
    // Its inside glows between the pieces, most in the middle. Further out there is only space between them.
    this.#core = [[430, 0xff3a08], [230, 0xffa040]].map(([wide = 0, tint = 0]) => {
      const sprite = new Sprite(art.glow);
      sprite.anchor.set(0.5);
      sprite.position.set(HEART.x, HEART.y);
      sprite.width = wide;
      sprite.height = wide * 0.75;
      sprite.tint = tint;
      sprite.blendMode = 'add';
      return sprite;
    });
    this.view.addChild(...this.#core);
    this.#pieces = SHARDS.map(({ middle }) => {
      const view = new Container(), ground = new Sprite(Texture.EMPTY), edge = new Sprite(Texture.EMPTY);
      edge.blendMode = 'add';
      view.pivot.set(middle.x, middle.y);
      view.addChild(ground, edge);
      this.view.addChild(view);
      return { view, ground, edge };
    });
    this.pose(1, 0);
  }

  /** Makes one of the pictures that are still missing or out of date. Each takes a moment, so whoever has time makes one a frame. Returns whether there was one to make. */
  prepare(): boolean {
    if (this.#light === null) { this.#light = crackLight(this.#renderer, this.#rock, CRACKS.map((way) => ({ way, wide: 3 }))); return true; }
    const n = this.#grounds.shift(), k = n ?? this.#edges.shift(), shape = SHARDS[k ?? -1]?.shape, piece = this.#pieces[k ?? -1];
    if (shape === undefined || piece === undefined) return false;
    const sprite = n === undefined ? piece.edge : piece.ground, old = sprite.texture, whole = new Container();
    if (n === undefined) { const glow = new Sprite(this.#light); glow.position.set(FRAME.x, FRAME.y); whole.addChild(glow); } else whole.addChild(place(new Sprite(this.#rock), 'home'), ...this.#craters());
    const cut = cutOut(this.#renderer, whole, shape);
    sprite.texture = cut.texture;
    sprite.position.copyFrom(cut.position);
    whole.destroy({ children: true });
    cut.destroy();
    old.destroy(true);
    return true;
  }
  /** Makes them all at once, for a rock that was broken before we came to look. */
  finish(): this {
    while (this.prepare());
    this.#light?.destroy(true);
    this.#light = Texture.EMPTY;
    return this;
  }
  /** Light along all the cracks, on a rock that has yet to come apart in them. */
  get light(): Texture { return this.#light ?? Texture.EMPTY; }

  #craters(): Sprite[] {
    const { texture, at } = this.#holes;
    return at.map(({ x, y }) => { const hole = place(new Sprite(texture), 'crater-new'); hole.position.set(x, y); return hole; });
  }
  /** Craters, which the cracks go through like everything else. */
  dig(at: readonly Point[]): void {
    this.#art.later('crater-new').then((texture) => {
      if (this.view.destroyed) return;
      this.#holes = { texture, at };
      this.#grounds = SHARDS.map((_, n) => n);
    }, () => undefined);
  }

  /** `apart` is 0 while it still holds together, and 1 at rest. `heat` is how bright it glows, and 1 is what stays. */
  pose(apart: number, dt: number, heat = 1): void {
    this.#age += motion.calm ? 0 : dt;
    this.#apart = apart;
    const ember = 0.8 + 0.14 * Math.sin(this.#age * 1.7);
    this.#core.forEach((core, n) => { core.alpha = Math.min(1, heat * ember * (n === 0 ? 0.9 : 0.45)); core.visible = apart > 0 && heat > 0; });
    this.#pieces.forEach(({ view, edge }, n) => {
      const { x, y, turn } = adrift(n, this.#age, apart);
      view.position.set(view.pivot.x + x, view.pivot.y + y);
      view.rotation = turn;
      edge.alpha = Math.min(1, 0.8 * heat * ember);
      edge.visible = heat > 0;
    });
  }

  /** Where the piece under it has taken a place. */
  carry(p: Point): Point & { readonly turn: number } {
    const n = shardAt(p), { x, y, turn } = adrift(n, this.#age, this.#apart), { middle } = SHARDS[n] ?? { middle: p }, dx = p.x - middle.x, dy = p.y - middle.y, c = Math.cos(turn), s = Math.sin(turn);
    return { x: middle.x + x + dx * c - dy * s, y: middle.y + y + dx * s + dy * c, turn };
  }

  /** The pictures that were made for it go with it. */
  destroy(): void {
    for (const { ground, edge } of this.#pieces) for (const { texture } of [ground, edge]) texture.destroy(true);
    this.#light?.destroy(true);
    this.view.destroy({ children: true });
  }
}
