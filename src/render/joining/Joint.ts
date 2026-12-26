/** What holds two rocks together: a bridge that came down between them, or a seam of broken stone with plates laid over it. Drawn from the middle of Anvil. */
import { Container, Graphics, Sprite } from 'pixi.js';
import type { Point } from '@game/board';
import type { Ore } from '@game/content';
import { place, seamArt, type Art } from '../art';
import { Lights } from '../Lights';
import type { Mood } from './model';

const HINGE: Point = { x: 134, y: -14 };
/** Half the width of the way, along the edge of the rock. */
const HALF = { x: 12, y: 7.5 } as const, PLANKS = 10, STONES = 52;
/** Seconds a cart takes to cross. */
export const CROSSING = 4.5;
const chance = (n: number): number => { const far = Math.sin(n * 91.7 + 47.3) * 43758.5453; return far - Math.floor(far); };
interface Look { readonly deck: readonly [number, number]; readonly side: number; readonly rail: number | null; readonly hump: number }
const LOOKS: Readonly<Record<Mood, Look>> = {
  asked: { deck: [0xb98a5c, 0xa5784c], side: 0x5b4030, rail: 0xd8a054, hump: 15 },
  pushed: { deck: [0x7d848f, 0x6c737e], side: 0x353942, rail: null, hump: 9 },
};
interface Cart { readonly view: Container; readonly shadow: Sprite; age: number }

export class Joint {
  readonly view = new Container();
  readonly #art: Art;
  readonly #look: Look;
  readonly #end: Point;
  readonly #way = new Graphics();
  readonly #rail = new Graphics();
  readonly #stones = new Container();
  readonly #carts = new Container();
  readonly #lights: Lights;
  #going: Cart[] = [];
  #drawn = -1;

  /** `at` is where the other rock lies from ours. */
  constructor(art: Art, mood: Mood, at: Point) {
    this.#art = art;
    this.#look = LOOKS[mood];
    // Straight across, however crooked they lie: always along the line from one edge to the other.
    const long = (at.x - at.y / 0.625) / 2 - HINGE.x * 1.18;
    this.#end = { x: HINGE.x + long, y: HINGE.y - long * 0.625 };
    this.#lights = new Lights(art.glow);
    if (mood === 'pushed') this.#pile(at);
    this.view.addChild(this.#way, this.#carts, this.#rail, this.#lights.view);
  }

  /** Stones that were ground off both of them, lying where they stuck: the small ones first, and big ones wedged on top. */
  #pile({ x: far }: Point): void {
    for (let n = 0; n < STONES; n += 1) {
      const stone = place(new Sprite(this.#art.still('pebble-wild')), 'pebble-wild'), p = (n * 0.618) % 1, size = 0.24 + 0.34 * (n / STONES) * (0.6 + 0.6 * chance(n));
      stone.position.set(72 + p * 126 + (far - 214) * 0.3 + (chance(n + 50) - 0.5) * 22, -94 + p * 98 + (chance(n + 90) - 0.5) * 12);
      stone.rotation = chance(n + 20) * 6.28;
      stone.scale.set(stone.scale.x * size, stone.scale.y * size * 0.86);
      stone.tint = [0xffffff, 0xb9aee0, 0xcfc6d2][n % 3] ?? 0xffffff;
      this.#stones.addChild(stone);
    }
    this.view.addChild(this.#stones);
  }

  /** The middle of the way, `p` of the way across, when it is lowered by `down`. */
  #at(p: number, down: number): Point {
    const turn = (1 - down) * 1.32, flat = Math.cos(turn), up = Math.sin(turn), dx = this.#end.x - HINGE.x, dy = this.#end.y - HINGE.y;
    return { x: HINGE.x + dx * p * flat, y: HINGE.y + dy * p * flat - p * dx * 1.12 * up - this.#look.hump * 4 * p * (1 - p) * down };
  }

  #lay(down: number): void {
    if (down === this.#drawn) return;
    this.#drawn = down;
    const way = this.#way.clear(), rail = this.#rail.clear(), { deck, side, rail: metal } = this.#look, at = Array.from({ length: PLANKS + 1 }, (_, n) => this.#at(n / PLANKS, down));
    this.#rail.visible = this.#way.visible = down > 0;
    const edge = (n: number, s: number, high = 0): [number, number] => { const p = at[n] ?? HINGE; return [p.x + HALF.x * s, p.y + HALF.y * s - high]; };
    // Its shadow on the stone, then the thick near side, and then one plank after another.
    way.poly([...edge(0, 1.2, -10), ...edge(PLANKS, 1.2, -10), ...edge(PLANKS, -0.8, -10), ...edge(0, -0.8, -10)]).fill({ color: 0x05060d, alpha: 0.34 * down });
    way.poly([...at.flatMap((_, n) => edge(n, 1)), ...at.flatMap((_, n) => edge(PLANKS - n, 1, -7))]).fill(side);
    for (let n = 0; n < PLANKS; n += 1) {
      way.poly([...edge(n, -1), ...edge(n + 1, -1), ...edge(n + 1, 1), ...edge(n, 1)]).fill(deck[n % 2 === 0 ? 0 : 1]);
      way.moveTo(...edge(n, -1)).lineTo(...edge(n, 1)).stroke({ color: side, width: 1.3, alpha: 0.75 });
    }
    way.moveTo(...edge(0, 1));
    for (let n = 1; n <= PLANKS; n += 1) way.lineTo(...edge(n, 1));
    way.stroke({ color: 0xffe6bd, width: 1.2, alpha: metal === null ? 0.25 : 0.55 });
    if (metal === null) return;
    // The far rail is behind whoever crosses, and the near one in front.
    for (const [s, pen] of [[-1, way], [1, rail]] as const) {
      for (let n = 0; n <= PLANKS; n += 2) pen.moveTo(...edge(n, s)).lineTo(...edge(n, s, 12)).stroke({ color: side, width: 3.6, cap: 'round' }).moveTo(...edge(n, s)).lineTo(...edge(n, s, 12)).stroke({ color: metal, width: 2, cap: 'round' });
      for (let n = 0; n < PLANKS; n += 2) pen.moveTo(...edge(n, s, 1)).lineTo(...edge(n + 2, s, 11)).stroke({ color: metal, width: 1.2, alpha: 0.8 });
      for (const [width, color] of [[4.4, side], [2.6, metal]] as const) { pen.moveTo(...edge(0, s, 12)); for (let n = 1; n <= PLANKS; n += 1) pen.lineTo(...edge(n, s, 12)); pen.stroke({ color, width, cap: 'round', join: 'round' }); }
    }
  }

  /** Sends a cart with one crate from their side to ours. */
  send(ore: Ore): void {
    const view = new Container(), shadow = new Sprite(this.#art.glow), load = new Sprite(this.#art.still(seamArt(ore))), name = seamArt(ore);
    shadow.anchor.set(0.5);
    shadow.tint = 0;
    shadow.width = 30;
    shadow.height = 13;
    place(load, name);
    load.scale.set(load.scale.x * 0.3, load.scale.y * 0.3);
    load.y = -9;
    // It rolls down and to the left, so that is the way its box and its lamp face.
    const box = new Graphics().poly([-11, -3, 1, -10, 11, -4, -1, 3]).fill(0x4a4f5c).poly([-11, -3, -1, 3, -1, 9, -11, 3]).fill(0xe0913a).poly([-1, 3, 11, -4, 11, 2, -1, 9]).fill(0xa9611f)
      .circle(-8, 6, 2.6).fill(0x15181f).circle(2, 9, 2.6).fill(0x15181f).circle(9, 4.5, 2.6).fill(0x15181f).circle(-7.5, 1.6, 1.5).fill(0xfff0c0);
    view.addChild(shadow, box, load);
    view.alpha = 0;
    this.#carts.addChild(view);
    this.#going.push({ view, shadow, age: 0 });
  }

  /** `down` goes from 0, before the way across is there, to 1, and `piled` is how much of the rubble there is. `heat` is what the stone still glows with. */
  update(dt: number, down = 1, piled = 1, heat = 0): void {
    this.#stones.children.forEach((stone, n) => { stone.alpha = Math.max(0, Math.min(1, piled * STONES * 1.1 - n)); });
    this.#lay(down);
    this.#going = this.#going.filter((cart) => {
      cart.age += dt;
      const p = cart.age / CROSSING, q = 1.22 - 1.44 * p, on = Math.max(0, Math.min(1, q)), at = this.#at(on, 1), past = q - on;
      if (p >= 1) { cart.view.destroy({ children: true }); return false; }
      cart.view.position.set(at.x + (this.#end.x - HINGE.x) * past, at.y + (this.#end.y - HINGE.y) * past - 5);
      cart.view.alpha = Math.min(1, p * 9, (1 - p) * 9);
      return true;
    });
    this.#lights.begin();
    if (this.#look.rail !== null && down > 0) for (let n = 0; n <= PLANKS; n += 2) for (const s of [-1, 1]) {
      const p = this.#at(n / PLANKS, down), x = p.x + HALF.x * s, y = p.y + HALF.y * s - 14, on = Math.max(0, Math.min(1, down * 6 - 5 + (1 - n / PLANKS) * 0.8));
      this.#lights.spot(x, y, 24, 0xffb45a, 0.5 * on);
      this.#lights.spot(x, y, 6, 0xfff2d0, on);
    }
    if (heat > 0.01) for (let n = 0; n < 9; n += 1) {
      const p = (n + 0.5) / 9, x = 72 + p * 126, y = -90 + p * 98;
      this.#lights.spot(x, y, 50, 0xff4a14, heat * (0.35 + 0.3 * chance(n)));
      this.#lights.spot(x, y + 3, 13, 0xffb060, heat * 0.6);
    }
    this.#lights.end();
  }
}
