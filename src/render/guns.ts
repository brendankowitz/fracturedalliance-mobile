/** The turrets as they are drawn: a base, and a head that turns on it. What they do is in the rules. */
import { Sprite, Texture } from 'pixi.js';
import { FLAT, TAU, type Point } from '@game/board';
import type { Kind } from '@game/content';
import { turretStats, type Muzzle, type TurretKind } from '@game/turrets';
import { frameFor, GUN_HEADINGS, TURNING, type Art } from './art';

export interface Gun {
  readonly head: TurretKind;
  readonly base: string;
  readonly muzzles: readonly Muzzle[];
  /** How far a shot pushes the head back. */
  readonly recoil: number;
  /** How fast it searches the sky, against today's turret. */
  readonly pace: number;
}

const GUNS: Readonly<Record<TurretKind, Omit<Gun, 'muzzles'>>> = {
  popgun: { head: 'popgun', base: 'popgun_base', recoil: 5, pace: 0.8 },
  turret: { head: 'turret', base: 'turret_base', recoil: 3.5, pace: 1 },
  // It fires so often that a recoil would make it tremble.
  catcher: { head: 'catcher', base: 'catcher_base', recoil: 0, pace: 1.8 },
};
/** How a kind of building is drawn if it is a turret. */
export function gunOf(kind: Kind): Gun | undefined {
  const stats = turretStats(kind);
  return stats === undefined ? undefined : { ...GUNS[kind as TurretKind], muzzles: stats.muzzles };
}

/** The heading of the picture that shows a turret. It is never tilted to make up the rest: a slow head would rock on its base. */
const shown = (heading: number): number => (frameFor(heading, GUN_HEADINGS) / GUN_HEADINGS) * TAU;

/** Where the ends of the barrels are in the picture, from the middle of the cell. */
export function muzzlesOf({ muzzles }: Gun, heading: number): Point[] {
  const baked = shown(heading), cos = Math.cos(baked), sin = Math.sin(baked);
  return muzzles.map(({ ahead, side, high }) => ({ x: cos * ahead - sin * side, y: (sin * ahead + cos * side) * FLAT - high }));
}

export function headOf({ head }: Gun): Sprite {
  const { width, height, x, y } = TURNING[head], sprite = new Sprite(Texture.EMPTY);
  sprite.anchor.set(x / width, y / height);
  sprite.width = width;
  sprite.height = height;
  return sprite;
}
/** Points a head along a heading. `kick` goes from 1, just after a shot, to 0. */
export function pointHead(sprite: Sprite, art: Art, { head, recoil }: Gun, heading: number, kick = 0): void {
  const back = recoil * kick;
  sprite.texture = art.turning(head)[frameFor(heading, GUN_HEADINGS)] ?? sprite.texture;
  sprite.position.set(-Math.cos(heading) * back, -Math.sin(heading) * back * FLAT);
}
