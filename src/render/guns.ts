/** The turrets as they are drawn: a base, and a head that turns on it. What they do is in the rules. */
import { Sprite, Texture } from 'pixi.js';
import { FLAT, TAU, turnBetween, type Point } from '@game/board';
import type { Kind } from '@game/content';
import { turretStats, type Muzzle, type TurretKind } from '@game/turrets';
import { frameFor, seenAt, TURNING, type Art } from './art';

export interface Gun {
  readonly head: TurretKind;
  readonly base: string;
  /** How far above the ground the head is tilted about. Anywhere else it would slide about on its base. */
  readonly pivot: number;
  readonly muzzles: readonly Muzzle[];
  /** How far a shot pushes the head back. */
  readonly recoil: number;
  /** How fast it searches the sky, against today's turret. */
  readonly pace: number;
  /** Its muzzles lie far to both sides, and hardly ahead. So it is their line that has to be right, not the way it points. */
  readonly wide: boolean;
}

const GUNS: Readonly<Record<TurretKind, Omit<Gun, 'muzzles'>>> = {
  popgun: { head: 'popgun', base: 'popgun_base', pivot: 15, recoil: 5, pace: 0.8, wide: false },
  turret: { head: 'turret', base: 'turret_base', pivot: 14, recoil: 3.5, pace: 1, wide: false },
  // It fires so often that a recoil would make it tremble.
  catcher: { head: 'catcher', base: 'catcher_base', pivot: 15, recoil: 0, pace: 1.8, wide: true },
};
/** How a kind of building is drawn if it is a turret. */
export function gunOf(kind: Kind): Gun | undefined {
  const stats = turretStats(kind);
  return stats === undefined ? undefined : { ...GUNS[kind as TurretKind], muzzles: stats.muzzles };
}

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
