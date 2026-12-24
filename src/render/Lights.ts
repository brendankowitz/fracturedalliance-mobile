/** Everything that only shines: flames, trails, rounds and lamps. Drawn afresh each frame from one pool, so that a full battle is one batch and leaves nothing to clear away. */
import { Container, Sprite, type Texture } from 'pixi.js';
import type { Point } from '@game/board';

export class Lights {
  readonly view = new Container();
  readonly #glow: Texture;
  readonly #pool: Sprite[] = [];
  #used = 0;

  constructor(glow: Texture) { this.#glow = glow; }

  begin(): void { this.#used = 0; }
  end(): void { for (let n = this.#used; n < this.#pool.length; n += 1) { const sprite = this.#pool[n]; if (sprite !== undefined) sprite.visible = false; } }

  #next(): Sprite {
    let sprite = this.#pool[this.#used];
    if (sprite === undefined) {
      sprite = new Sprite(this.#glow);
      sprite.anchor.set(0.5);
      sprite.blendMode = 'add';
      this.#pool.push(sprite);
      this.view.addChild(sprite);
    }
    this.#used += 1;
    sprite.visible = true;
    return sprite;
  }
  spot(x: number, y: number, size: number, tint: number, alpha: number): void {
    const s = this.#next();
    s.position.set(x, y);
    s.rotation = 0;
    s.width = s.height = size;
    s.tint = tint;
    s.alpha = alpha;
  }
  /** A soft streak from one place to another. */
  beam(a: Point, b: Point, width: number, tint: number, alpha: number): void {
    const s = this.#next(), dx = b.x - a.x, dy = b.y - a.y;
    s.position.set((a.x + b.x) / 2, (a.y + b.y) / 2);
    s.rotation = Math.atan2(dy, dx);
    // The light has faded out well before the edge of its picture, so the streak is drawn longer than it is.
    s.width = Math.sqrt(dx * dx + dy * dy) * 1.35 + width;
    s.height = width;
    s.tint = tint;
    s.alpha = alpha;
  }
}
