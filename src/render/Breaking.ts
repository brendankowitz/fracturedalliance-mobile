/** Two rocks meeting: light runs in cracks across theirs, it comes apart with its buildings still on it, and dust hides what is left until it settles. */
import { Container, Graphics, Rectangle, Sprite, Texture, type Renderer } from 'pixi.js';
import { FLAT, TAU, type Point } from '@game/board';
import { slice, type Art } from './art';
import type { Effects } from './Effects';
import type { RockPicture } from './Rock';
import { CRACKS, FRAME, crackLight, cutOut, frame, ragged } from './Shards';

/** Seconds after they touch: when it breaks, when the dust is thickest, and when it is nearly gone. */
export const BREAKS = 1.05;
const THICK = 4.1, CLEAR = 6.2;
/** How many small plates fly off round the blow. */
const FLAKES = 9;
/** How many clouds of dust there are, of how many different ones, and the colours of what they are made of. */
const CLOUDS = { many: 16, kinds: 4 } as const, TINTS = [0xa88a78, 0x6f5f66, 0xe0a070, 0x4f4650, 0x8a7480] as const;
/** What is fainter than this nobody sees, but drawing it costs as much as anything else. */
const FAINT = 0.02;

interface Flake { readonly view: Container; readonly out: Point; readonly spin: number }
interface Chip { readonly sprite: Sprite; readonly way: Point; readonly size: number; readonly spin: number; readonly hot: boolean }
interface Dust { readonly sprite: Sprite; readonly from: Point; readonly way: Point; readonly size: number; readonly late: number }

/** What lies over the picture is in `front`, and what lies on their rock is in `skin`. */
export class Breaking {
  readonly front = new Container();
  readonly skin = new Container();
  readonly #art: Art;
  readonly #rock: RockPicture;
  readonly #blow: Point;
  readonly #breaks: boolean;
  readonly #light: Sprite;
  readonly #cracks = new Sprite();
  readonly #reveal = new Graphics();
  readonly #textures: Texture[] = [];
  readonly #flakes: Flake[] = [];
  readonly #fires = new Map<number, Sprite>();
  readonly #chips: Chip[] = [];
  readonly #dust: Dust[] = [];
  readonly #still: boolean;
  #flames: readonly Texture[] = [];
  #age = 0;
  #booms = 0;

  /** `blow` is where they touch, in the picture of their rock. */
  constructor(art: Art, renderer: Renderer, rock: RockPicture, blow: Point, breaks: boolean, still: boolean) {
    this.#art = art;
    this.#rock = rock;
    this.#blow = blow;
    this.#breaks = breaks;
    this.#still = still;
    this.#light = new Sprite(art.glow);
    this.#light.anchor.set(0.5);
    this.#light.blendMode = 'add';
    if (breaks) this.#flake(renderer);
    this.#crack(renderer);
    this.#scatter(renderer);
    this.front.addChild(this.#light);
    if (breaks) rock.shatter(renderer, still);
    art.later('fire').then((sheet) => { this.#flames = slice(sheet, 8, 1); }, () => undefined);
  }

  /** Light runs along the cracks that it will come apart in, and in small ones round the blow. */
  #crack(renderer: Renderer): void {
    const { x, y } = this.#blow, small = Array.from({ length: 7 }, (_, n) => {
      const turn = -Math.PI * (0.04 + n * 0.153), far = 95 + 60 * Math.abs(Math.sin(n * 4.1)), end = { x: x + Math.cos(turn) * far, y: y + Math.sin(turn) * far };
      return { way: [...ragged(this.#blow, end, 71 + n * 13), end], wide: 1.8 };
    });
    const heart = CRACKS[0]?.[0] ?? this.#blow;
    this.#cracks.texture = crackLight(renderer, this.#rock.ground, [...CRACKS.map((way) => ({ way, wide: 3.4 })), { way: [...ragged(this.#blow, heart, 9), heart], wide: 3.4 }, ...small]);
    this.#textures.push(this.#cracks.texture);
    this.#cracks.position.set(FRAME.x, FRAME.y);
    this.#cracks.blendMode = 'add';
    this.#cracks.mask = this.#reveal;
    this.skin.addChild(this.#cracks, this.#reveal);
  }

  /** Cuts the ground round the blow into small plates, which fly off for good. */
  #flake(renderer: Renderer): void {
    const texture = renderer.generateTexture({ target: this.#rock.view, frame: frame(), resolution: 2 }), { x: cx, y: cy } = this.#blow;
    const corner = (k: number): Point => {
      const n = (k + FLAKES) % FLAKES, turn = (n + 0.3 * Math.sin(n * 5.3)) * (TAU / FLAKES), far = 74 * (1 + 0.3 * Math.sin(n * 3.7));
      return { x: cx + Math.cos(turn) * far, y: cy + Math.sin(turn) * far * 0.9 };
    };
    for (let k = 0; k < FLAKES; k += 1) {
      const a = corner(k), b = corner(k + 1), side = (end: Point, n: number): Point[] => ragged(this.#blow, end, 11 + ((n + FLAKES) % FLAKES) * 7);
      const shape = [...side(a, k), ...ragged(a, b, 501 + k * 13), b, ...side(b, k + 1).slice(1).reverse()], middle = { x: (cx + a.x + b.x) / 3, y: (cy + a.y + b.y) / 3 };
      const view = new Container(), whole = new Sprite(texture);
      whole.position.set(FRAME.x, FRAME.y);
      const plate = cutOut(renderer, whole, shape);
      whole.destroy();
      this.#textures.push(plate.texture);
      view.pivot.set(middle.x, middle.y);
      view.addChild(plate);
      const dx = middle.x - cx, dy = middle.y - cy, far = Math.max(1, Math.sqrt(dx * dx + dy * dy));
      this.#flakes.push({ view, out: { x: dx / far, y: dy / far - 0.35 }, spin: (dx / far) * 1.1 + 0.3 * Math.sin(dx) });
      this.skin.addChild(view);
    }
    texture.destroy(true);
  }

  /** Stones and dust. What was hit goes on the way it was pushed, in fans, and only a little comes back. */
  #scatter(renderer: Renderer): void {
    const fans = [-2.75, -2.05, -1.5, -0.95, -0.35], kinds = ['pebble-wild', 'pebble-wild', 'boom'] as const;
    for (let n = 0; n < (this.#breaks ? 64 : 36); n += 1) {
      const turn = (fans[n % fans.length] ?? 0) + (Math.random() - 0.5) * 0.3 + (n % 13 === 0 ? Math.PI : 0), pace = 90 + 430 * Math.random() ** 1.6, hot = kinds[n % 3] === 'boom', sprite = new Sprite(hot ? this.#art.glow : this.#art.still('pebble-wild'));
      sprite.anchor.set(0.5);
      sprite.rotation = turn;
      if (hot) { sprite.blendMode = 'add'; sprite.tint = 0xffa850; } else if (n % 4 === 0) sprite.tint = 0xffb890;
      this.front.addChild(sprite);
      this.#chips.push({ sprite, way: { x: Math.cos(turn) * pace, y: Math.sin(turn) * pace * 0.8 }, size: hot ? 9 + Math.random() * 8 : 7 + 34 * Math.random() ** 2.5, spin: (Math.random() - 0.5) * 3, hot });
    }
    const clouds = Array.from({ length: CLOUDS.kinds }, () => this.#cloud(renderer));
    for (let n = 0; n < CLOUDS.many; n += 1) {
      const sprite = new Sprite(clouds[n % clouds.length]), turn = (n * 2.4) % TAU, far = Math.sqrt((n + 0.5) / CLOUDS.many);
      sprite.anchor.set(0.5);
      sprite.rotation = Math.random() * TAU;
      this.front.addChild(sprite);
      this.#dust.push({ sprite, from: { x: Math.cos(turn) * far * 255, y: Math.sin(turn) * far * 195 - 120 }, way: { x: Math.cos(turn) * 34, y: Math.sin(turn) * 16 - 7 }, size: 190 + Math.random() * 170, late: Math.random() * 0.8 });
    }
  }
  /** A few puffs in one picture. As thick to look at as each of them drawn by itself, and far less to draw. */
  #cloud(renderer: Renderer): Texture {
    const puffs = new Container();
    for (let n = 0; n < 6; n += 1) {
      const puff = new Sprite(this.#art.still('smoke')), size = 70 + Math.random() * 90, room = 118 - size * 0.55;
      puff.anchor.set(0.5);
      // Ragged on purpose: a round one looks like a ball of wool.
      puff.position.set((Math.random() - 0.5) * 2 * room, (Math.random() - 0.5) * room);
      puff.rotation = Math.random() * TAU;
      puff.width = puff.height = size;
      puff.tint = TINTS[Math.floor(Math.random() * TINTS.length)] ?? 0xffffff;
      puffs.addChild(puff);
    }
    const texture = renderer.generateTexture({ target: puffs, frame: new Rectangle(-120, -120, 240, 240), resolution: 1 });
    puffs.destroy({ children: true });
    this.#textures.push(texture);
    return texture;
  }

  /** `at` is where they touch on the screen. */
  draw(since: number, dt: number, at: Point, effects: Effects): void {
    this.#age += dt;
    const broken = Math.max(0, since - BREAKS), grown = Math.min(1, since / BREAKS), breaks = this.#breaks;
    if (broken === 0 || !breaks) this.#reveal.clear().circle(this.#blow.x, this.#blow.y, 30 + 620 * grown ** 1.7).fill(0xffffff);
    // Where it holds, the light goes out again and the cracks close.
    this.#cracks.alpha = (0.55 + 0.45 * Math.random()) * (broken === 0 ? 1 : breaks ? 0 : Math.max(0, 1 - broken / 2.2));
    this.#cracks.visible = this.#reveal.visible = this.#cracks.alpha > FAINT;
    // Its pieces go once, and never come back together.
    this.#rock.shards?.pose(1 - Math.exp(-broken * 1.1), dt, broken === 0 ? 0 : 1 + 1.4 * Math.exp(-broken * 0.6));
    for (const { view, out, spin } of this.#flakes) {
      const go = 1 - Math.exp(-broken * 0.6);
      view.visible = broken > 0;
      view.position.set(view.pivot.x + out.x * go * 260, view.pivot.y + out.y * go * 230);
      view.rotation = spin * go;
      view.scale.set(1 - 0.25 * go);
      view.alpha = Math.max(0, Math.min(1, (3.2 - broken) / 1.2));
      view.visible &&= view.alpha > FAINT;
    }
    this.#burn(broken);
    this.#glare(since, at);
    for (const { sprite, way, size, spin, hot } of this.#chips) {
      const reach = 1 - Math.exp(-broken * 0.75);
      sprite.visible = broken > 0;
      sprite.position.set(at.x + way.x * reach, at.y + way.y * reach);
      sprite.width = size * (hot ? 3.4 * (1 - reach) + 1 : 1 + reach * 0.4);
      sprite.height = size * (hot ? 1 : 1 + reach * 0.4);
      if (!hot) sprite.rotation = broken * spin;
      sprite.alpha = Math.max(0, Math.min(1, ((hot ? 3 : 5.4) - broken) / 1.6));
      sprite.visible &&= sprite.alpha > FAINT;
    }
    for (const { sprite, from, way, size, late } of this.#dust) {
      const rise = Math.max(0, Math.min(1, (since - 2.1 - late) / (THICK - 2.1 - late))), fall = Math.max(0, (since - THICK - late * 0.5) / (CLEAR - THICK));
      sprite.position.set(at.x + from.x * (0.5 + 0.5 * rise) + way.x * (rise + fall * 2.6), at.y + from.y * (0.4 + 0.6 * rise) + way.y * (rise + fall * 2));
      sprite.width = sprite.height = size * (0.5 + 0.75 * rise + 0.5 * fall);
      sprite.rotation += dt * 0.07;
      sprite.alpha = 0.95 * rise * Math.max(0, 1 - fall);
      sprite.visible = sprite.alpha > FAINT;
    }
    this.#booms -= dt;
    if (this.#booms <= 0 && broken > 0 && broken < (breaks ? 2.2 : 0.7)) {
      this.#booms = 0.08;
      const turn = -Math.PI * Math.random(), wide = 40 + broken * 60;
      effects.boom(at.x + Math.cos(turn) * wide, at.y + Math.sin(turn) * wide * 1.2, 14 + Math.random() * 24);
    }
  }

  /** Some of what still stands on it burns for a while, wherever its piece takes it. */
  #burn(broken: number): void {
    const spots = this.#rock.spots, size = Math.max(0, Math.min(1, broken * 3)) * Math.max(0, Math.min(1, (CLEAR - BREAKS - broken) / 1.6));
    for (const [id, spot] of spots) {
      if (id % 3 === 0 || (!this.#breaks && id % 5 !== 1)) continue;
      let fire = this.#fires.get(id);
      if (fire === undefined) {
        fire = new Sprite();
        fire.anchor.set(0.5, 1);
        this.#fires.set(id, fire);
        this.skin.addChild(fire);
      }
      fire.position.set(spot.x, spot.y + 2);
      fire.texture = this.#flames[Math.floor(this.#age * 12 + id * 3) % 8] ?? Texture.EMPTY;
      fire.width = 44 * size;
      fire.height = 55 * size;
    }
    for (const [id, fire] of this.#fires) fire.visible = size > 0 && spots.has(id);
  }

  /** The pictures that were made for it go with it. */
  destroy(): void { for (const texture of this.#textures) texture.destroy(true); }

  #glare(since: number, at: Point): void {
    const strong = this.#still ? 0.4 : 1, burst = since - BREAKS;
    this.#light.position.set(at.x, at.y);
    if (burst < 0) {
      // Where they touch it is already too bright to look at.
      this.#light.tint = 0xffe2b0;
      this.#light.width = 120 + 330 * (since / BREAKS) ** 2;
      this.#light.height = this.#light.width * FLAT;
      this.#light.alpha = strong * (0.7 + 0.3 * Math.random());
      return;
    }
    this.#light.tint = burst < 0.16 ? 0xffffff : 0xffa858;
    this.#light.width = this.#light.height = 560 + 1500 * Math.min(1, burst * 4);
    this.#light.alpha = strong * (burst < 0.16 ? 1 : 0.8 * Math.exp(-(burst - 0.16) * 1.1));
    this.#light.visible = this.#light.alpha > FAINT;
  }
}
