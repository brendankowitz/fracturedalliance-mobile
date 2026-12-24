/** Two rocks meeting: light runs in cracks across theirs, it comes apart with its buildings still on it, and dust hides what is left until it settles. */
import { Container, Graphics, Rectangle, Sprite, Texture, type Renderer } from 'pixi.js';
import { FLAT, TAU, type Point } from '@game/board';
import { slice, type Art } from './art';
import type { Effects } from './Effects';
import { motion } from './motion';
import type { RockPicture } from './Rock';
import { CRACKS, FRAME, SHARDS, crackLight, cutOut, frame, ragged, type Shards } from './Shards';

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
  readonly #renderer: Renderer;
  readonly #rock: RockPicture;
  readonly #shards: Shards;
  readonly #light: Sprite;
  readonly #plates = new Container();
  /** The cracks that it comes apart in, and the small ones round the blow. */
  readonly #cracks = new Container();
  readonly #long = new Sprite();
  readonly #small = new Sprite();
  /** Lets the light of the cracks through. It only ever changes its size: a new and larger circle for each frame stopped the picture for a second. */
  readonly #reveal = new Graphics().circle(0, 0, 100).fill(0xffffff);
  readonly #textures: Texture[] = [];
  readonly #flakes: Flake[] = [];
  readonly #fires = new Map<number, Sprite>();
  readonly #chips: Chip[] = [];
  readonly #dust: Dust[] = [];
  readonly #clouds: Texture[] = [];
  /** The pictures that are still to be made. Those of its `pieces` are no use on a rock that holds. */
  #todo: { readonly make: () => void; readonly pieces: boolean }[];
  #blow: Point | null = null;
  #breaks = false;
  #flames: readonly Texture[] = [];
  #age = 0;
  #booms = 0;

  constructor(art: Art, renderer: Renderer, rock: RockPicture) {
    this.#art = art;
    this.#renderer = renderer;
    this.#rock = rock;
    this.#shards = rock.split(renderer);
    this.#light = new Sprite(art.glow);
    this.#light.anchor.set(0.5);
    this.#light.blendMode = 'add';
    for (const sprite of [this.#long, this.#small]) { sprite.position.set(FRAME.x, FRAME.y); sprite.blendMode = 'add'; }
    this.#cracks.addChild(this.#long, this.#small);
    this.#cracks.mask = this.#reveal;
    this.skin.addChild(this.#plates, this.#cracks, this.#reveal);
    const piece = { make: (): void => { this.#shards.prepare(); }, pieces: true };
    this.#todo = [
      { make: () => { this.#shards.prepare(); this.#long.texture = this.#shards.light; }, pieces: false },
      ...Array.from({ length: CLOUDS.kinds }, (_, kind) => ({ make: (): void => { this.#cloud(kind); }, pieces: false })),
      ...SHARDS.flatMap(() => [piece, piece]),
    ];
    art.later('fire').then((sheet) => { this.#flames = slice(sheet, 8, 1); }, () => undefined);
  }

  /** Makes one of the pictures. Each takes a moment, and all of them at once would stop the game in its best second. */
  prepare(): boolean {
    const next = this.#todo.shift();
    next?.make();
    return next !== undefined;
  }
  /** Settles where they touch, in the picture of their rock. What is cut round that place can be made from now on, and it stays there. */
  aim(blow: Point): Point {
    if (this.#blow !== null) return this.#blow;
    this.#blow = blow;
    let whole = Texture.EMPTY;
    this.#todo.unshift({ make: () => { this.#crack(blow); }, pieces: false });
    this.#todo.push({ make: () => { whole = this.#keep(this.#renderer.generateTexture({ target: this.#rock.view, frame: frame(), resolution: 2 })); }, pieces: true });
    for (let k = 0; k < FLAKES; k += 1) this.#todo.push({ make: () => { this.#flake(whole, blow, k); }, pieces: true });
    return blow;
  }
  /** They touch. The cracks have to be there now, and the rest before it breaks. */
  meet(breaks: boolean): void {
    this.#breaks = breaks;
    if (!breaks) this.#todo = this.#todo.filter(({ pieces }) => !pieces);
    while ((this.#long.texture === Texture.EMPTY || this.#small.texture === Texture.EMPTY) && this.prepare());
    this.#scatter();
    this.front.addChild(this.#light);
  }
  /** Whether they have touched. */
  get met(): boolean { return this.#light.parent !== null; }
  #keep(texture: Texture): Texture { this.#textures.push(texture); return texture; }

  /** Small cracks round the blow, and one to the middle of the rock. */
  #crack(blow: Point): void {
    const { x, y } = blow, small = Array.from({ length: 7 }, (_, n) => {
      const turn = -Math.PI * (0.04 + n * 0.153), far = 95 + 60 * Math.abs(Math.sin(n * 4.1)), end = { x: x + Math.cos(turn) * far, y: y + Math.sin(turn) * far };
      return { way: [...ragged(blow, end, 71 + n * 13), end], wide: 1.8 };
    });
    const heart = CRACKS[0]?.[0] ?? blow;
    this.#small.texture = this.#keep(crackLight(this.#renderer, this.#rock.ground, [{ way: [...ragged(blow, heart, 9), heart], wide: 3 }, ...small]));
  }

  /** Cuts one of the small plates out of the ground round the blow, which fly off for good. */
  #flake(texture: Texture, blow: Point, k: number): void {
    const { x: cx, y: cy } = blow, corner = (at: number): Point => {
      const n = (at + FLAKES) % FLAKES, turn = (n + 0.3 * Math.sin(n * 5.3)) * (TAU / FLAKES), far = 74 * (1 + 0.3 * Math.sin(n * 3.7));
      return { x: cx + Math.cos(turn) * far, y: cy + Math.sin(turn) * far * 0.9 };
    };
    const a = corner(k), b = corner(k + 1), side = (end: Point, n: number): Point[] => ragged(blow, end, 11 + ((n + FLAKES) % FLAKES) * 7);
    const shape = [...side(a, k), ...ragged(a, b, 501 + k * 13), b, ...side(b, k + 1).slice(1).reverse()], middle = { x: (cx + a.x + b.x) / 3, y: (cy + a.y + b.y) / 3 };
    const view = new Container(), whole = new Sprite(texture);
    whole.position.set(FRAME.x, FRAME.y);
    const plate = cutOut(this.#renderer, whole, shape);
    whole.destroy();
    this.#keep(plate.texture);
    view.pivot.set(middle.x, middle.y);
    view.addChild(plate);
    const dx = middle.x - cx, dy = middle.y - cy, far = Math.max(1, Math.sqrt(dx * dx + dy * dy));
    this.#flakes.push({ view, out: { x: dx / far, y: dy / far - 0.35 }, spin: (dx / far) * 1.1 + 0.3 * Math.sin(dx) });
    this.#plates.addChild(view);
  }

  /** Stones and dust. What was hit goes on the way it was pushed, in fans, and only a little comes back. */
  #scatter(): void {
    const fans = [-2.75, -2.05, -1.5, -0.95, -0.35], kinds = ['pebble-wild', 'pebble-wild', 'boom'] as const;
    for (let n = 0; n < (this.#breaks ? 64 : 36); n += 1) {
      const turn = (fans[n % fans.length] ?? 0) + (Math.random() - 0.5) * 0.3 + (n % 13 === 0 ? Math.PI : 0), pace = 90 + 430 * Math.random() ** 1.6, hot = kinds[n % 3] === 'boom', sprite = new Sprite(hot ? this.#art.glow : this.#art.still('pebble-wild'));
      sprite.anchor.set(0.5);
      sprite.rotation = turn;
      if (hot) { sprite.blendMode = 'add'; sprite.tint = 0xffa850; } else if (n % 4 === 0) sprite.tint = 0xffb890;
      this.front.addChild(sprite);
      this.#chips.push({ sprite, way: { x: Math.cos(turn) * pace, y: Math.sin(turn) * pace * 0.8 }, size: hot ? 9 + Math.random() * 8 : 7 + 34 * Math.random() ** 2.5, spin: (Math.random() - 0.5) * 3, hot });
    }
    for (let n = 0; n < CLOUDS.many; n += 1) {
      const sprite = new Sprite(this.#clouds[n % CLOUDS.kinds]), turn = (n * 2.4) % TAU, far = Math.sqrt((n + 0.5) / CLOUDS.many);
      sprite.anchor.set(0.5);
      sprite.rotation = Math.random() * TAU;
      this.front.addChild(sprite);
      this.#dust.push({ sprite, from: { x: Math.cos(turn) * far * 255, y: Math.sin(turn) * far * 195 - 120 }, way: { x: Math.cos(turn) * 34, y: Math.sin(turn) * 16 - 7 }, size: 190 + Math.random() * 170, late: Math.random() * 0.8 });
    }
  }
  /** A few puffs in one picture. As thick to look at as each of them drawn by itself, and far less to draw. */
  #cloud(kind: number): void {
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
    const texture = this.#keep(this.#renderer.generateTexture({ target: puffs, frame: new Rectangle(-120, -120, 240, 240), resolution: 1 }));
    puffs.destroy({ children: true });
    this.#clouds[kind] = texture;
    this.#dust.forEach(({ sprite }, n) => { if (n % CLOUDS.kinds === kind) sprite.texture = texture; });
  }

  /** `at` is where they touch on the screen. */
  draw(since: number, dt: number, at: Point, effects: Effects): void {
    this.#age += dt;
    this.prepare();
    const blow = this.#blow ?? at, broken = Math.max(0, since - BREAKS), grown = Math.min(1, since / BREAKS), breaks = this.#breaks;
    if (breaks && broken > 0 && this.#rock.shards === null) { while (this.prepare()); this.#rock.shatter(this.#shards); }
    this.#reveal.position.set(blow.x, blow.y);
    this.#reveal.scale.set(0.3 + 6.2 * grown ** 1.7);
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
  destroy(): void {
    this.front.destroy({ children: true });
    this.skin.destroy({ children: true });
    this.#shards.destroy();
    for (const texture of this.#textures) texture.destroy(true);
  }

  #glare(since: number, at: Point): void {
    const strong = motion.calm ? 0.4 : 1, burst = since - BREAKS;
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
