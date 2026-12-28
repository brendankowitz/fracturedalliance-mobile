/** What every short scene of the story is made of. */
import { Container, Sprite, Texture } from 'pixi.js';
import type { Art } from '../art';
import type { Noise } from '../joining/Meeting';
import { sizeOf } from '../art';

export type SceneId = 'opening' | 'halls' | 'odo';
/** A sound, and when it is heard. */
export interface Heard { readonly at: number; readonly noise: Noise; readonly pitch?: number; readonly strength?: number }
/** One scene as it is drawn. Its middle is at 0, 0, and 390 wide is as wide as the screen. */
export interface Picture {
  readonly view: Container;
  readonly sky: string;
  /** How far down the screen its middle is. */
  readonly middle: number;
  /** Draws the moment `age`, in seconds after the beginning. Gives the colour that lies over the sky. `far` is how much of the height of the screen is above the middle, in px of the picture. */
  draw(age: number, calm: boolean, far: number): number;
  destroy(): void;
}
export interface Telling {
  /** The pictures it is made of, beyond those that come with the game. */
  readonly needs: readonly string[];
  readonly seconds: number;
  /** Seconds in which it comes out of the dark, and goes back into it. */
  readonly dawns: number;
  readonly fades: number;
  readonly sounds: readonly Heard[];
  readonly draw: (art: Art) => Picture;
}

/** From 0 to 1 between two moments, gently at both ends. */
export const ease = (age: number, from: number, to: number): number => { const p = Math.max(0, Math.min(1, (age - from) / (to - from))); return p * p * (3 - 2 * p); };
export const mix = (from: number, to: number, p: number): number => from + (to - from) * p;
/** From one colour to another. */
export const blend = (from: number, to: number, p: number): number => [16, 8, 0].reduce((all, k) => all | (Math.round(mix((from >> k) & 255, (to >> k) & 255, p)) << k), 0);
/** Anything between 0 and 1 that is always the same for the same number. */
export const chance = (n: number): number => { const far = Math.sin(n * 127.1 + 311.7) * 43758.5453; return far - Math.floor(far); };
/** One of the game's own pictures, with its middle where the game has it. */
export function still(art: Art, name: string): Sprite {
  const { width, height, x, y } = sizeOf(name), sprite = new Sprite(art.still(name));
  sprite.anchor.set(x / width, y / height);
  sprite.width = width;
  sprite.height = height;
  return sprite;
}

/** Something that floats by, turning slowly and always the same way. */
export interface Floats { readonly art: string; readonly x: number; readonly y: number; readonly size: number; readonly turn: number; readonly spin: number; readonly dx: number; readonly dy: number }
export class Drifting {
  readonly view = new Container();
  readonly #all: readonly (Floats & { readonly sprite: Sprite })[];
  constructor(art: Art, all: readonly Floats[]) {
    this.#all = all.map((one) => { const sprite = new Sprite(art.still(one.art)); sprite.anchor.set(0.5); sprite.width = sprite.height = one.size; this.view.addChild(sprite); return { ...one, sprite }; });
  }
  draw(age: number, calm: boolean, tint: number): void {
    const now = calm ? 0 : age;
    for (const { sprite, x, y, dx, dy, turn, spin } of this.#all) { sprite.position.set(x + dx * now, y + dy * now); sprite.rotation = turn + spin * now; sprite.tint = tint; }
  }
}
/** A plain black sheet that lies over everything. */
export function veil(): Sprite { const sprite = new Sprite(Texture.WHITE); sprite.tint = 0x05060d; return sprite; }
