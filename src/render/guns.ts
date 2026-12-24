/** The turrets as they are drawn: a base, and a head that turns on it. What they do is in the rules. */
import { Sprite, Texture } from 'pixi.js';
import { FLAT, TAU, turnBetween, type Point } from '@game/board';
import { frameFor, seenAt, TURNING, type Art } from './art';

/** The end of a barrel: how far ahead of the middle, how far to its right, and how high above the ground, in board pixels. */
interface Muzzle { readonly ahead: number; readonly side: number; readonly high: number }
export interface Gun {
  readonly head: 'turret' | 'popgun' | 'catcher';
  readonly base: string;
  /** How far above the ground the head is tilted about. Anywhere else it would slide about on its base. */
  readonly pivot: number;
  /** As far as tools/models/buildings.py has them. */
  readonly muzzles: readonly Muzzle[];
  /** How far a shot pushes the head back. */
  readonly recoil: number;
  /** How fast it searches the sky, against today's turret. */
  readonly pace: number;
  /** Its muzzles lie far to both sides, and hardly ahead. So it is their line that has to be right, not the way it points. */
  readonly wide: boolean;
}

const GUNS: Readonly<Record<string, Gun>> = {
  popgun: { head: 'popgun', base: 'popgun_base', pivot: 15, muzzles: [{ ahead: 24.4, side: 0, high: 23.6 }], recoil: 5, pace: 0.8, wide: false },
  turret: { head: 'turret', base: 'turret_base', pivot: 14, muzzles: [{ ahead: 30.9, side: 5, high: 25.8 }, { ahead: 30.9, side: -5, high: 25.8 }], recoil: 3.5, pace: 1, wide: false },
  // It fires so often that a recoil would make it tremble.
  catcher: { head: 'catcher', base: 'catcher_base', pivot: 15, muzzles: [{ ahead: 8.2, side: 17.4, high: 17.8 }, { ahead: 8.2, side: -17.4, high: 17.8 }], recoil: 0, pace: 1.8, wide: true },
};
/** How a kind of building is drawn if it is a turret. */
export const gunOf = (kind: string): Gun | undefined => GUNS[kind];

/** Which of the 24 pictures shows a heading, and how far it has to be tilted to do so exactly. A turret was taken from where the board is seen, unlike the ships. */
export function pictureFor(heading: number, wide = false): { readonly frame: number; readonly tilt: number } {
  const frame = frameFor(heading), off = wide ? TAU / 4 : 0;
  return { frame, tilt: turnBetween(seenAt((frame / 24) * TAU + off), seenAt(heading + off)) };
}

/** Where the ends of the barrels are in the picture, from the middle of the cell. */
export function muzzlesOf({ muzzles, pivot, wide }: Gun, heading: number): Point[] {
  const { frame, tilt } = pictureFor(heading, wide), baked = (frame / 24) * TAU;
  const cos = Math.cos(baked), sin = Math.sin(baked), c = Math.cos(tilt), s = Math.sin(tilt);
  return muzzles.map(({ ahead, side, high }) => {
    const x = cos * ahead - sin * side, y = (sin * ahead + cos * side) * FLAT - high + pivot;
    return { x: x * c - y * s, y: x * s + y * c - pivot };
  });
}

export function headOf({ head, pivot }: Gun): Sprite {
  const { width, height, x, y } = TURNING[head], sprite = new Sprite(Texture.EMPTY);
  sprite.anchor.set(x / width, (y - pivot) / height);
  sprite.width = width;
  sprite.height = height;
  return sprite;
}
/** Points a head along a heading. `kick` goes from 1, just after a shot, to 0. */
export function pointHead(sprite: Sprite, art: Art, { head, pivot, recoil, wide }: Gun, heading: number, kick = 0): void {
  const { frame, tilt } = pictureFor(heading, wide), back = recoil * kick;
  sprite.texture = art.turning(head)[frame] ?? sprite.texture;
  // The picture turns in steps of 15 degrees. The rest is made up by tilting it.
  sprite.rotation = tilt;
  sprite.position.set(-Math.cos(heading) * back, -pivot - Math.sin(heading) * back * FLAT);
}
