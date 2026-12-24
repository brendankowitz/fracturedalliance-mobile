/** The canteen has a small life of its own: a stew that steams, and a sign whose lamp fails now and then. Moved by hand like the faces, 12 poses a second. */
import { Container, Sprite, type Texture } from 'pixi.js';

const POSES = 12;
/** Poses in one round of the sign, and those in which it is dark. Two short ones and a rest, or it would tremble. */
const SIGN = { round: 96, dark: [[60, 62], [65, 68]] } as const;
/** Three wisps, one after the other. Steam is slow, so each of its poses is held for two. */
const WISPS = 3, RISES = 36, HELD = 2;
/** The mouth of the pot in tools/models/buildings.py, in points of the board from the middle of the cell. */
const POT = { x: 0, y: -39 } as const;

export const isCanteen = (kind: string): boolean => kind === 'canteen';
/** Whether the sign is lit, so many seconds on. */
export function isLit(time: number): boolean {
  const pose = Math.floor(time * POSES) % SIGN.round;
  return !SIGN.dark.some(([from, to]) => pose >= from && pose < to);
}
export interface Wisp { readonly x: number; readonly y: number; readonly size: number; readonly alpha: number }
/** Where a wisp of steam is, so many seconds on. It leans to one side and then to the other on its way up. */
export function wispAt(time: number, n: number): Wisp {
  const pose = Math.floor((time * POSES) / HELD) * HELD, p = ((pose + (n * RISES) / WISPS) % RISES) / RISES;
  return { x: POT.x + Math.sin(p * 5 + n * 2) * 4 * p + 4 * p, y: POT.y - 34 * p, size: 17 + 21 * p, alpha: 0.6 * Math.sin(Math.PI * Math.sqrt(p)) };
}

export class Kitchen {
  readonly view = new Container();
  readonly #dark: Sprite;
  readonly #steam: readonly Sprite[];
  /** Two canteens are never in step. */
  readonly #from = Math.random() * 60;

  constructor(dark: Sprite, smoke: Texture) {
    this.#dark = dark;
    this.#steam = Array.from({ length: WISPS }, () => { const wisp = new Sprite(smoke); wisp.anchor.set(0.5); wisp.blendMode = 'add'; return wisp; });
    this.view.addChild(dark, ...this.#steam);
  }
  /** `open` is whether anybody cooks. With less movement the sign just shines. */
  pose(time: number, open: boolean, calm: boolean): void {
    const now = time + this.#from;
    this.#dark.visible = !open || !(calm || isLit(now));
    for (const [n, sprite] of this.#steam.entries()) {
      sprite.visible = open && !calm;
      if (!sprite.visible) continue;
      const { x, y, size, alpha } = wispAt(now, n);
      sprite.position.set(x, y);
      sprite.width = sprite.height = size;
      sprite.alpha = alpha;
    }
  }
}
