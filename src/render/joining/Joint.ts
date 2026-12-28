/** What holds two rocks together: a bridge that both sides built, or a seam of broken stone with plates and clamps over it. The pieces are modelled in tools/models/joints.py. Drawn from the middle of Anvil. */
import { Container, Sprite, Texture } from 'pixi.js';
import type { Mood } from '@game/approach';
import type { Point } from '@game/board';
import { CROSSING } from '@game/joining';
import type { Cart } from '@game/pieces';
import { place, seamArt, type Art } from '../art';
import { Lights } from '../Lights';
import { motion } from '../motion';

/** Where the way begins on Anvil. A rock that lies to the left of us has the same on the other side. */
const HINGE: Point = { x: 134, y: -14 };
/** Seconds that somebody on foot takes to cross. */
const WALK = 9;
/** The rows of pieces: how many there are, and the frame of each on the board, with its origin. */
const ROWS = {
  bridge: { count: 7, width: 150, height: 150, x: 30, y: 114 }, bridge_rail: { count: 7, width: 150, height: 150, x: 30, y: 114 },
  plates: { count: 4, width: 110, height: 90, x: 28, y: 62 }, clamps: { count: 2, width: 80, height: 70, x: 40, y: 42 },
  rubble: { count: 8, width: 80, height: 80, x: 40, y: 48 }, cart: { count: 1, width: 60, height: 50, x: 30, y: 32 },
} as const;
type Row = keyof typeof ROWS;
/** Cells from one end to the other, how much it swells in the middle, and which piece is laid when: the bridge from both ends, with the middle one last. */
const WAYS = {
  asked: { row: 'bridge', long: 2.75, hump: 0.52, order: [0, 6, 1, 5, 2, 4, 3] },
  pushed: { row: 'plates', long: 1.69, hump: 0.1, order: [0, 1, 2, 3] },
} as const;
/** The lamps on the models: along the rock, across to the other one, and up, in cells. */
const LAMPS = {
  asked: [[-0.44, 0, 0.64], [0.44, 0, 0.64], [0.48, 1.375, 0.5], [-0.44, 2.75, 0.64], [0.44, 2.75, 0.64]],
  pushed: [[-0.4, -0.02, 0.34], [0.4, -0.02, 0.34], [-0.4, 1.71, 0.34], [0.4, 1.71, 0.34]],
} as const;
/** Where the clamps are along the seam, from its back corner. The way across lies at about 0.7. */
const CLAMPS = [0.1, 0.36, 0.98] as const;
const STONES = 38;
const chance = (n: number): number => { const far = Math.sin(n * 91.7 + 47.3) * 43758.5453; return far - Math.floor(far); };
const ease = (p: number): number => { const q = Math.max(0, Math.min(1, p)); return q * q * (3 - 2 * q); };
/** From cells on the model to the picture, as the camera of tools/models sees it. */
const seen = (along: number, across: number, up: number): Point => ({ x: HINGE.x + 32 * (along + across), y: HINGE.y + 20 * (along - across) - 35.3 * up });
/** The line where they meet, from the back to the front. */
export const seamAt = (p: number): Point => ({ x: 72 + p * 126, y: -94 + p * 98 });

interface Laid { readonly views: readonly Sprite[]; readonly at: Point; readonly middle: Point; readonly begin: number; readonly end: number; down: boolean }
interface Stone { readonly view: Sprite; readonly y: number; readonly size: number; readonly from: number }
interface Load { readonly view: Container; readonly tub: Sprite }
interface Walker { readonly age: number; readonly lane: number }

export class Joint {
  readonly view = new Container();
  readonly #art: Art;
  readonly #mood: Mood;
  readonly #carts = new Container();
  readonly #lights: Lights;
  /** Sprites whose pictures may still be on their way. */
  #waiting: { readonly sprite: Sprite; readonly row: Row; readonly n: number }[] = [];
  readonly #laid: Laid[] = [];
  /** Whether every stone and plate lies where it will stay, in its picture. */
  #still = false;
  readonly #stones: Stone[] = [];
  readonly #shadow: Sprite;
  /** By the tick each of them set out. */
  readonly #going = new Map<number, Load>();
  #walkers: Walker[] = [];

  /** `at` is where the other rock lies from ours. */
  constructor(art: Art, mood: Mood, at: Point) {
    this.#art = art;
    this.#mood = mood;
    this.#lights = new Lights(art.glow);
    // Lit from the other side then, which nobody has noticed yet.
    if (at.x < 0) this.view.scale.x = -1;
    const { row, order, long } = WAYS[mood], count = order.length, low = new Container(), high = new Container();
    this.#shadow = new Sprite(art.glow);
    this.#shadow.anchor.set(0.5);
    this.#shadow.tint = 0;
    const middle = seen(0, long / 2, 0);
    this.#shadow.position.set(middle.x, middle.y + 12);
    this.#shadow.width = 46 * long;
    this.#shadow.height = 25 * long;
    if (mood === 'pushed') this.#pile(Math.abs(at.x));
    // The far end first, so that nearer pieces lie over it.
    for (let n = count - 1; n >= 0; n -= 1) {
      const turn = order.findIndex((k) => k === n), views = [this.#piece(row, n, low), ...(mood === 'asked' ? [this.#piece('bridge_rail', n, high)] : [])], spread = mood === 'asked' ? 0.125 : 0.14;
      this.#laid.push({ views, at: HINGE, middle: seen(0, ((n + 0.5) / count) * long, 0), begin: turn * spread, end: turn * spread + 0.24, down: false });
    }
    if (mood === 'pushed') CLAMPS.forEach((p, n) => {
      const spot = seamAt(p);
      this.#laid.push({ views: [this.#piece('clamps', n % 2, low)], at: spot, middle: spot, begin: 0.5 + n * 0.12, end: 0.72 + n * 0.12, down: false });
    });
    this.view.addChild(this.#shadow, low, this.#carts, high, this.#lights.view);
  }

  #piece(row: Row, n: number, on: Container): Sprite {
    const { width, height, x, y } = ROWS[row], sprite = new Sprite(Texture.EMPTY);
    sprite.anchor.set(x / width, y / height);
    this.#waiting.push({ sprite, row, n });
    on.addChild(sprite);
    return sprite;
  }
  /** Gives their pictures to those that have none yet. */
  #dress(): void {
    if (this.#waiting.length === 0) return;
    this.#waiting = this.#waiting.filter(({ sprite, row, n }) => {
      const texture = this.#art.strip(row, ROWS[row].count)[n];
      if (sprite.destroyed) return false;
      if (texture === undefined) return true;
      sprite.texture = texture;
      return false;
    });
  }
  /** Px of the board for each px of a picture. */
  #unit(sprite: Sprite, row: Row): number { return sprite.texture === Texture.EMPTY ? 0 : ROWS[row].width / sprite.texture.width; }

  /** What was ground off both of them and stuck: slabs and splinters, ours brown and theirs in columns, with gravel between. Nothing high stands where the way goes over. */
  #pile(far: number): void {
    const pile = new Container(), all = Array.from({ length: STONES }, (_, n) => {
      const p = (n * 0.618) % 1, way = Math.abs(p - 0.68) < 0.2, small = way || n % 3 === 0, kind = small ? ([6, 7, 0, 4] as const)[n % 4] ?? 6 : Math.floor(chance(n + 7) * 6), at = seamAt(p);
      return { p, kind, size: small ? 0.34 + 0.2 * chance(n) : 0.4 + 0.42 * chance(n), x: at.x + (far - 214) * 0.3 + (chance(n + 50) - 0.5) * 30, y: at.y + (chance(n + 90) - 0.5) * 16 };
    });
    for (const [n, { kind, size, x, y }] of [...all].sort((a, b) => a.y - b.y).entries()) {
      const view = this.#piece('rubble', kind, pile);
      view.position.set(x, y);
      view.rotation = (chance(n + 20) - 0.5) * 0.5;
      this.#stones.push({ view, y, size, from: chance(n + 130) * 0.8 });
    }
    this.view.addChild(pile);
  }

  /** Shows the carts between their side and ours, at the tick `now` and its part. Where each of them is by then is a matter of the rules. */
  carry(carts: readonly Cart[], now: number): void {
    for (const [left, { view }] of this.#going) if (!carts.some((cart) => cart.left === left)) { view.destroy({ children: true }); this.#going.delete(left); }
    for (const cart of carts) {
      const { view, tub } = this.#going.get(cart.left) ?? this.#load(cart), p = Math.max(0, Math.min(1, (now - cart.left) / CROSSING[this.#mood])), q = 1.2 - 1.4 * p, at = this.#top(q), next = this.#top(q - 0.02);
      tub.scale.set(this.#unit(tub, 'cart') * 0.94);
      view.position.set(at.x, at.y);
      // Its picture is taken on level ground. On the way up and down it leans with the planks.
      view.rotation = Math.atan2(at.y - next.y, at.x - next.x) - Math.atan2(-20, 32);
      view.alpha = Math.min(1, p * 9, (1 - p) * 9);
    }
  }
  #load({ ore, left }: Cart): Load {
    const view = new Container(), shadow = new Sprite(this.#art.glow), name = seamArt(ore), load = place(new Sprite(this.#art.still(name)), name);
    shadow.anchor.set(0.5);
    shadow.tint = 0;
    shadow.width = 34;
    shadow.height = 17;
    load.scale.set(load.scale.x * 0.3, load.scale.y * 0.3);
    load.y = -10;
    view.addChild(shadow);
    const tub = this.#piece('cart', 0, view);
    view.addChild(load);
    this.#carts.addChild(view);
    const made = { view, tub };
    this.#going.set(left, made);
    return made;
  }
  /** Somebody comes over with a lantern. */
  walk(lane: number): void { this.#walkers.push({ age: 0, lane }); }

  /** The top of the way, `q` of the way across. It goes on along the ground at both ends. */
  #top(q: number, lane = 0): Point {
    const { long, hump } = WAYS[this.#mood], on = Math.max(0, Math.min(1, q));
    return seen(lane, q * long, 0.07 * Math.min(1, on * 9, (1 - on) * 9) + hump * 4 * on * (1 - on));
  }

  /** `down` goes from 0, before the way across is there, to 1, and `piled` is how much of the rubble there is. `heat` is what the stone still glows with. Returns where pieces have just come down. */
  update(dt: number, down = 1, piled = 1, heat = 0): Point[] {
    this.#dress();
    const came: Point[] = [], asked = this.#mood === 'asked', still = this.#still && down >= 1 && piled >= 1;
    if (!still) for (const { view, y, size, from } of this.#stones) {
      // It is pushed up out of the seam, and does not fall from the sky.
      const p = ease((piled - from) / 0.2), scale = this.#unit(view, 'rubble') * size;
      view.visible = p > 0;
      view.scale.set(scale * (0.55 + 0.45 * p), scale * (0.4 + 0.6 * p));
      view.y = y + 9 * (1 - p);
    }
    if (!still) for (const laid of this.#laid) {
      const p = Math.max(0, Math.min(1, (down - laid.begin) / (laid.end - laid.begin))), row = laid.views.length > 1 ? 'bridge' : laid.at === HINGE ? 'plates' : 'clamps';
      // Those who are careful set it down. The others let it drop.
      const high = motion.calm ? 0 : asked ? 58 * (1 - ease(p)) : 74 * (1 - p * p);
      for (const view of laid.views) { view.visible = p > 0; view.alpha = Math.min(1, p * 4); view.scale.set(this.#unit(view, row)); view.position.set(laid.at.x, laid.at.y - high); }
      if (p >= 1 && !laid.down) { laid.down = true; came.push(laid.middle); }
    }
    this.#still = this.#waiting.length === 0 && down >= 1 && piled >= 1;
    this.#shadow.alpha = 0.4 * ease(down);
    this.#lights.begin();
    const lit = Math.max(0, Math.min(1, down * 6 - 5));
    for (const [along, across, up] of LAMPS[this.#mood]) {
      const { x, y } = seen(along, across, up);
      this.#lights.spot(x, y, asked ? 34 : 24, asked ? 0xffb45a : 0xff8a3a, 0.55 * lit);
      this.#lights.spot(x, y, 8, 0xfff2d0, 0.9 * lit);
    }
    this.#walkers = this.#walkers.map(({ age, lane }) => ({ age: age + dt, lane })).filter(({ age }) => age < WALK);
    for (const { age, lane } of this.#walkers) {
      const p = age / WALK, { x, y } = this.#top(1.35 - 1.7 * p, lane), there = Math.min(1, p * 8, (1 - p) * 8), step = motion.calm ? 0 : Math.abs(Math.sin(age * 5 + lane * 20)) * 1.2;
      this.#lights.spot(x, y - 8 - step, 22, 0xffb45a, 0.6 * there);
      this.#lights.spot(x, y - 8 - step, 6, 0xfff2d0, there);
    }
    if (heat > 0.01) for (let n = 0; n < 9; n += 1) {
      const { x, y } = seamAt((n + 0.5) / 9);
      this.#lights.spot(x, y + 2, 50, 0xff4a14, heat * (0.35 + 0.3 * chance(n)));
      this.#lights.spot(x, y + 5, 13, 0xffb060, heat * 0.6);
    }
    this.#lights.end();
    return came;
  }
}
