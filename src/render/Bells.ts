/** Fire in the three engine bells that Helion sank into Anvil. The bells are part of the rock's picture, so only what burns in them is drawn here. */
import { Container, Sprite, type Texture } from 'pixi.js';
import { ENGINE_CELLS, type Point } from '@game/board';
import type { Colony } from '@game/state';
import type { Art } from './art';

/** Their mouths, as tools/models/rock.py prints them, in the order of `ENGINE_CELLS`. */
const MOUTHS = [{ x: -119.8, y: 165.3, radius: 19 }, { x: 0, y: 218.4, radius: 23.8 }, { x: 109.3, y: 159.1, radius: 19 }] as const;
/** The mouth under an engine's cell. */
export const mouthOf = (cell: number): Point => MOUTHS[ENGINE_CELLS.indexOf(cell)] ?? MOUTHS[1];
/** How hard one burns, from 0 for dark. 1 is the usual, and more is too much. */
interface Fire { readonly push: number; /** Working, but not burning now: a pilot light. */ readonly idle?: boolean; readonly hurt?: boolean; /** At 1 it breaks. */ readonly heat?: number }
const DARK: Fire = { push: 0 };

export class Bells {
  readonly view = new Container();
  readonly #flames: readonly Texture[];
  readonly #lit: { readonly flame: Sprite; readonly glow: Sprite; readonly core: Sprite }[];
  #age = 0;

  constructor(art: Art) {
    this.#flames = art.flame;
    this.#lit = MOUTHS.map(({ x, y }) => {
      const flame = new Sprite(art.flame[0]), glow = new Sprite(art.glow), core = new Sprite(art.glow);
      flame.anchor.set(0.5, 0.04);
      glow.anchor.set(0.5);
      core.anchor.set(0.5);
      flame.blendMode = glow.blendMode = core.blendMode = 'add';
      flame.position.set(x, y);
      glow.position.set(x, y + 6);
      core.position.set(x, y - 1);
      this.view.addChild(glow, core, flame);
      return { flame, glow, core };
    });
  }

  /** Lights each bell. Returns the mouths that are smoking. */
  burn(fires: readonly Fire[], dt: number): Point[] {
    this.#age += dt;
    return MOUTHS.flatMap((mouth, n) => {
      const lit = this.#lit[n], { push, idle = false, hurt = false, heat = 0 } = fires[n] ?? DARK;
      if (lit === undefined) return [];
      const { flame, glow, core } = lit, { radius } = mouth, beat = 0.92 + 0.08 * Math.sin(this.#age * 23 + n * 2);
      // A damaged or overheated one catches, and goes out, and catches again.
      const cough = (hurt || heat > 0.7) && Math.sin(this.#age * 9 + n) + Math.sin(this.#age * 23.7) < (hurt ? 0.9 : -0.6) ? (hurt ? 0 : 0.35) : 1, power = push * cough;
      flame.visible = power > 0;
      flame.texture = this.#flames[Math.floor(this.#age * 18 + n * 3) % 8] ?? flame.texture;
      flame.width = radius * (3.4 + 0.8 * push);
      flame.height = radius * 10 * power * beat;
      glow.visible = power > 0;
      glow.tint = 0xff7a2a;
      glow.width = glow.height = radius * (7.5 + 1.5 * push) * beat;
      glow.alpha = Math.min(0.95, 0.5 * power);
      core.visible = power > 0 || idle || heat > 0.1;
      core.tint = heat > 0.4 ? 0xff4a20 : idle && power === 0 ? 0xffa04a : 0xffdca0;
      core.width = radius * (idle && power === 0 ? 2.1 : 2.6 + heat * 2.4);
      core.height = core.width * 0.45;
      core.alpha = idle && power === 0 ? 0.55 + 0.15 * Math.sin(this.#age * 2.4 + n) : 0.9;
      return hurt || heat > 0.5 ? [mouth] : [];
    });
  }
}

/** The fire in each bell of a colony's engines. Other rocks have none. */
export function firesOf(colony: Colony, push: number, heat: Readonly<Record<number, number>> = {}): Fire[] {
  return ENGINE_CELLS.map((cell) => {
    const engine = colony.buildings.find((b) => b.kind === 'engine' && b.cell === cell);
    if (engine === undefined || colony.rock !== 0) return DARK;
    return engine.hurt ? { push: push > 0 ? 0.35 : 0, hurt: true } : engine.on ? { push, idle: true, heat: heat[engine.id] ?? 0 } : DARK;
  });
}
