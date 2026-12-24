/** Fire, smoke, light and sparks. Decoration only: it lives on its own clock and nothing waits for it. */
import { Container, Sprite, type Texture } from 'pixi.js';
import type { Art } from './art';

interface Live { readonly view: Sprite; readonly life: number; age: number; readonly move: (p: number, dt: number) => void }
type Layer = 'smoke' | 'fire' | 'light';
/** A phone has only so much to give. Past this, sparks and smoke are left out, and nobody misses them. */
const CROWDED = 420;

export class Effects {
  readonly view = new Container();
  readonly #art: Art;
  /** Each layer is drawn in one go, with its own sprites to use again. */
  readonly #layers: Readonly<Record<Layer, { readonly view: Container; readonly spare: Sprite[] }>>;
  #live: Live[] = [];

  constructor(art: Art) {
    this.#art = art;
    this.#layers = { smoke: { view: new Container(), spare: [] }, fire: { view: new Container(), spare: [] }, light: { view: new Container(), spare: [] } };
    this.view.addChild(this.#layers.smoke.view, this.#layers.fire.view, this.#layers.light.view);
  }

  #add(layer: Layer, texture: Texture, { x, y, size, tint = 0xffffff, life }: { x: number; y: number; size: number; tint?: number; life: number }, move: (s: Sprite, p: number, dt: number) => void): void {
    const { view, spare } = this.#layers[layer];
    let s = spare.pop();
    if (s === undefined) {
      s = new Sprite();
      s.anchor.set(0.5);
      if (layer === 'light') s.blendMode = 'add';
      view.addChild(s);
    }
    const sprite = s;
    sprite.texture = texture;
    sprite.visible = true;
    sprite.alpha = 1;
    sprite.rotation = 0;
    sprite.tint = tint;
    sprite.position.set(x, y);
    sprite.width = sprite.height = size;
    this.#live.push({ view: sprite, life, age: 0, move: (p, dt) => { move(sprite, p, dt); } });
    move(sprite, 0, 0);
  }

  flash(x: number, y: number, size: number, tint: number, life = 0.16): void {
    this.#add('light', this.#art.glow, { x, y, size, tint, life }, (s, p) => { s.alpha = 1 - p; });
  }

  /** A light that swells and fades, for work going on. */
  ember(x: number, y: number, size: number, tint: number, life: number): void {
    this.#add('light', this.#art.glow, { x, y, size, tint, life }, (s, p) => { s.alpha = 0.5 * Math.sin(p * Math.PI); });
  }

  boom(x: number, y: number, radius: number): void {
    this.flash(x, y, radius * 5, 0xff8a3a, 0.5);
    const turn = Math.random() * 6.28, frames = this.#art.boom;
    this.#add('fire', frames[0] ?? this.#art.glow, { x, y, size: radius * 3.2, life: 0.75 }, (s, p) => { s.rotation = turn; s.texture = frames[Math.min(11, Math.floor(p * 12))] ?? s.texture; });
    this.sparks(x, y, 9, radius * 3, 0xffc46a);
    this.puff(x, y, radius * 1.6, 1.4);
  }

  /** A warhead landing: white light, a ring running out over the ground, and pieces of whatever was there. */
  blast(x: number, y: number, radius: number): void {
    this.flash(x, y, radius * 9, 0xfff2d8, 0.22);
    this.boom(x, y - radius * 0.3, radius);
    this.ring(x, y, radius * 4.2, 0xffb070, 0.45);
    this.debris(x, y, 7, radius * 2.2);
    for (let n = 0; n < 3; n += 1) this.puff(x + (n - 1) * radius * 0.7, y, radius * 1.5, 1.6 + n * 0.3);
  }
  ring(x: number, y: number, size: number, tint: number, life: number): void {
    this.#add('light', this.#art.ring, { x, y, size: 1, tint, life }, (s, p) => {
      const out = 1 - (1 - p) ** 2;
      s.width = size * out;
      s.height = size * out * 0.625;
      s.alpha = 1 - p;
    });
  }
  debris(x: number, y: number, count: number, reach: number): void {
    if (this.#live.length > CROWDED) return;
    const stone = this.#art.still('pebble-wild');
    for (let n = 0; n < count; n += 1) {
      const angle = Math.random() * 6.28, far = reach * (0.5 + Math.random()), up = 26 + Math.random() * 44, turn = (Math.random() - 0.5) * 14, size = 9 + Math.random() * 11;
      this.#add('smoke', stone, { x, y, size, tint: 0xb9a08c, life: 0.7 + Math.random() * 0.4 }, (s, p) => {
        s.position.set(x + Math.cos(angle) * far * p, y + Math.sin(angle) * far * p * 0.625 - up * 4 * p * (1 - p));
        s.rotation = turn * p;
        s.alpha = Math.min(1, (1 - p) * 4);
      });
    }
  }

  sparks(x: number, y: number, count: number, reach: number, tint: number): void {
    if (this.#live.length > CROWDED) return;
    for (let n = 0; n < count; n += 1) {
      const angle = Math.random() * 6.28, far = reach * (0.4 + Math.random() * 0.6);
      this.#add('light', this.#art.glow, { x, y, size: 9, tint, life: 0.35 + Math.random() * 0.35 }, (s, p) => {
        const out = 1 - (1 - p) ** 2;
        s.position.set(x + Math.cos(angle) * far * out, y + Math.sin(angle) * far * out * 0.8 + p * p * 14);
        s.alpha = 1 - p;
      });
    }
  }

  puff(x: number, y: number, size: number, life = 1.8, rise = 46, wind = 0): void {
    if (this.#live.length > CROWDED) return;
    const lean = (Math.random() - 0.2) * 16 * (rise / 46) + wind, from = Math.random() * 6.28;
    this.#add('smoke', this.#art.still('smoke'), { x, y, size, life }, (s, p) => {
      s.position.set(x + lean * p, y - rise * p);
      s.width = s.height = size * (0.5 + p * 1.2);
      s.alpha = 0.6 * (1 - p) * Math.min(1, p * 8);
      s.rotation = from + p * life * 0.4;
    });
  }

  /** A shield taking a hit: a skin of light, that gives a little. */
  shell(x: number, y: number, size = 80): void {
    this.#add('light', this.#art.bubble, { x, y: y - 14, size, tint: 0x9fe8ff, life: 0.5 }, (s, p) => {
      s.alpha = 1 - p;
      s.width = size * (1 + p * 0.14);
      s.height = size * 0.84 * (1 + p * 0.14);
    });
  }

  /** A crate on its way from the store up into the hold, or down from there in its own time. */
  crate(texture: Texture, from: { x: number; y: number }, to: { x: number; y: number }, life = 0.62): void {
    const fly = (s: Sprite, p: number): void => {
      const q = p * p * (3 - 2 * p);
      s.position.set(from.x + (to.x - from.x) * q, from.y + (to.y - from.y) * q);
      s.alpha = p > 0.9 ? (1 - p) * 10 : 1;
    };
    this.#add('light', this.#art.glow, { ...from, size: 40, tint: 0xffd98a, life }, fly);
    this.#add('fire', texture, { ...from, size: 44, life }, (s, p) => { fly(s, p); s.width = s.height = 44 - 22 * p * p * (3 - 2 * p); });
  }

  update(dt: number): void {
    let kept = 0;
    for (const live of this.#live) {
      live.age += dt;
      if (live.age < live.life) { live.move(live.age / live.life, dt); this.#live[kept] = live; kept += 1; continue; }
      live.view.visible = false;
      const { parent } = live.view;
      for (const layer of Object.values(this.#layers)) if (layer.view === parent) layer.spare.push(live.view);
    }
    this.#live.length = kept;
  }
}
