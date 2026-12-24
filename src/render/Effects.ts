/** Fire, smoke, light and sparks. Decoration only: it lives on its own clock and nothing waits for it. */
import { Container, Graphics, Sprite, type Texture } from 'pixi.js';
import type { Art } from './art';

interface Live { readonly views: readonly Container[]; readonly life: number; age: number; readonly move: (p: number, dt: number) => void }

export class Effects {
  readonly view = new Container();
  /**
   * Lights and solid things apart. Each change between the two is one more order to the graphics chip, and a raid
   * throws dozens of both. What shines lies on top, and only the glow behind a crate lies underneath.
   */
  readonly #under = new Container();
  readonly #solid = new Container();
  readonly #light = new Container();
  readonly #art: Art;
  #live: Live[] = [];

  constructor(art: Art) { this.#art = art; this.view.addChild(this.#under, this.#solid, this.#light); }

  #add(view: Container, life: number, move: Live['move']): void {
    (view.blendMode === 'add' ? this.#light : this.#solid).addChild(view);
    this.#start([view], life, move);
  }
  #start(views: readonly Container[], life: number, move: Live['move']): void {
    this.#live.push({ views, life, age: 0, move });
    move(0, 0);
  }
  #sprite(texture: Texture, x: number, y: number, size: number, tint = 0xffffff, light = true): Sprite {
    const sprite = new Sprite(texture);
    sprite.anchor.set(0.5);
    sprite.position.set(x, y);
    sprite.width = sprite.height = size;
    sprite.tint = tint;
    if (light) sprite.blendMode = 'add';
    return sprite;
  }

  flash(x: number, y: number, size: number, tint: number, life = 0.16): void {
    const s = this.#sprite(this.#art.glow, x, y, size, tint);
    this.#add(s, life, (p) => { s.alpha = 1 - p; });
  }

  /** A light that swells and fades, for work going on. */
  ember(x: number, y: number, size: number, tint: number, life: number): void {
    const s = this.#sprite(this.#art.glow, x, y, size, tint);
    this.#add(s, life, (p) => { s.alpha = 0.5 * Math.sin(p * Math.PI); });
  }

  boom(x: number, y: number, radius: number): void {
    this.flash(x, y, radius * 5, 0xff8a3a, 0.5);
    const fire = this.#sprite(this.#art.boom[0] ?? this.#art.glow, x, y, radius * 3.2, 0xffffff, false);
    fire.rotation = Math.random() * 6.28;
    this.#add(fire, 0.75, (p) => { fire.texture = this.#art.boom[Math.min(11, Math.floor(p * 12))] ?? fire.texture; });
    this.sparks(x, y, 9, radius * 3, 0xffc46a);
    this.puff(x, y, radius * 1.6, 1.4);
  }

  sparks(x: number, y: number, count: number, reach: number, tint: number): void {
    for (let n = 0; n < count; n += 1) {
      const angle = Math.random() * 6.28, far = reach * (0.4 + Math.random() * 0.6), s = this.#sprite(this.#art.glow, x, y, 9, tint);
      this.#add(s, 0.35 + Math.random() * 0.35, (p) => {
        const out = 1 - (1 - p) ** 2;
        s.position.set(x + Math.cos(angle) * far * out, y + Math.sin(angle) * far * out * 0.8 + p * p * 14);
        s.alpha = 1 - p;
      });
    }
  }

  puff(x: number, y: number, size: number, life = 1.8): void {
    const s = this.#sprite(this.#art.still('smoke'), x, y, size, 0xffffff, false), lean = (Math.random() - 0.2) * 16;
    s.rotation = Math.random() * 6.28;
    this.#add(s, life, (p, dt) => {
      s.position.set(x + lean * p, y - 46 * p);
      s.width = s.height = size * (0.5 + p * 1.2);
      s.alpha = 0.6 * (1 - p) * Math.min(1, p * 8);
      s.rotation += dt * 0.4;
    });
  }

  /** A shield taking a hit: a skin of light, brightest where it was struck. */
  shell(x: number, y: number): void {
    const ring = new Graphics().ellipse(0, 0, 34, 27).fill({ color: 0x59d8ff, alpha: 0.2 }).stroke({ color: 0xbff4ff, width: 2 });
    ring.position.set(x, y - 14);
    ring.blendMode = 'add';
    this.#add(ring, 0.5, (p) => { ring.alpha = 1 - p; ring.scale.set(1 + p * 0.12); });
  }

  /** A crate on its way from the store up into the hold. */
  crate(texture: Texture, from: { x: number; y: number }, to: { x: number; y: number }): void {
    const glow = this.#sprite(this.#art.glow, from.x, from.y, 40, 0xffd98a), crate = this.#sprite(texture, from.x, from.y, 44, 0xffffff, false);
    this.#under.addChild(glow);
    this.#solid.addChild(crate);
    this.#start([glow, crate], 0.62, (p) => {
      const q = p * p * (3 - 2 * p), x = from.x + (to.x - from.x) * q, y = from.y + (to.y - from.y) * q;
      crate.position.set(x, y); glow.position.set(x, y);
      crate.width = crate.height = 44 - 22 * q;
      glow.alpha = crate.alpha = p > 0.9 ? (1 - p) * 10 : 1;
    });
  }

  update(dt: number): void {
    for (const live of this.#live) {
      live.age += dt;
      if (live.age < live.life) live.move(live.age / live.life, dt);
      else for (const view of live.views) view.destroy();
    }
    this.#live = this.#live.filter((live) => live.age < live.life);
  }
}
