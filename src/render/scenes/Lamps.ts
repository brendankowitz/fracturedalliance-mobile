/** The lamps of a thing that was baked in the dark: one picture of light for each group of them, laid over it. tools/models/scenes.py makes them, and pack.py says where each belongs. */
import { Container, Rectangle, Sprite, Texture } from 'pixi.js';
import table from '../../../design/art/lamps.json';
import type { Point } from '@game/board';
import type { Art } from '../art';

type Table = typeof table;
export type Lit = keyof Table;
export type LampOf<What extends Lit> = keyof Table[What]['lamps'] & string;

export class Lamps<What extends Lit> {
  readonly view = new Container();
  readonly #lamps = new Map<string, Sprite>();
  readonly #cuts: Texture[] = [];

  /** `middle` is where the thing's own middle lies in the frame that it was baked in. Its picture has to be here already. */
  constructor(art: Art, what: What, middle: Point) {
    const { density, lamps } = table[what], { source } = art.still(`${what}-lamps`);
    for (const [name, [left = 0, top = 0, wide = 0, high = 0, from = 0]] of Object.entries<number[]>(lamps)) {
      const cut = new Texture({ source, frame: new Rectangle(0, from, wide, high) }), sprite = new Sprite(cut);
      sprite.blendMode = 'add';
      sprite.position.set(left / density - middle.x, top / density - middle.y);
      sprite.scale.set(1 / density);
      sprite.visible = false;
      this.#cuts.push(cut);
      this.#lamps.set(name, sprite);
      this.view.addChild(sprite);
    }
  }
  /** How bright one group burns, from 0 for out. */
  set(name: LampOf<What>, bright: number, tint = 0xffffff): void {
    const sprite = this.#lamps.get(name);
    if (sprite === undefined) return;
    sprite.visible = bright > 0.004;
    sprite.alpha = bright;
    sprite.tint = tint;
  }
  /** The file itself stays, for the next time. */
  destroy(): void { for (const cut of this.#cuts) cut.destroy(); }
}
