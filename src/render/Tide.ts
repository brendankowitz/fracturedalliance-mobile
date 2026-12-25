/** What the great tide looks like: the planet grows in the sky as we slip, dust and stones stream past us towards it, and the ground leans. All of it is slow and even, and nothing shakes. */
import { Container, Graphics, Sprite, type Application } from 'pixi.js';
import type { GameState } from '@game/state';
import { isFalling, isHigh, isTide } from '@game/tide';
import type { Art } from './art';
import { motion } from './motion';
import { skyOf } from './pictures';

/** Where the planet, or the sun, hangs in each sky, as a part of the picture. */
const HANGS: Readonly<Record<string, readonly [number, number]>> = { 'sky-home': [0.9, 0.195], 'sky-frost': [0.224, 0.178], 'sky-dust': [0.273, 0.195] };
/** How many times as large it is once we have slipped all the way, how far the ground leans by then, and how much of both can come or go in a second. */
const GROWS = 2.3, LEANS = 0.13, PACE = 0.06;
/** How many grains and stones there are, how much of their way they go in a second, and how many times as fast at high tide. */
const DUST = 84, STONES = 30, FLOW = 0.1, HIGH = 2.4;
/** Lanes that look as if they were thrown, and are the same in every frame. */
const lane = (n: number): number => (n * 0.6180339) % 1;

export class Tide {
  readonly view = new Container();
  readonly #dust = new Graphics();
  readonly #stones: readonly Sprite[];
  /** How far we have slipped, as it is shown. */
  #slip = 0;
  /** How fast it streams, and how far it has come. */
  #flow = 0;
  #way = 0;
  #clock = 0;

  constructor(art: Art) {
    this.#stones = Array.from({ length: STONES }, () => { const stone = new Sprite(art.still('pebble-wild')); stone.anchor.set(0.5); return stone; });
    this.view.addChild(this.#dust, ...this.#stones);
    this.view.visible = false;
  }

  /** How far the ground leans. With less movement it does not. */
  get lean(): number { return motion.calm ? 0 : this.#slip * LEANS; }

  /** `top` and `free` are what the panels leave of the screen. `now` is for a rock that has only just come into view, and `clock` are the seconds of the game: what streams stands still while it is paused. */
  update(state: GameState | null, sky: Sprite, { screen }: Application, room: { readonly top: number; readonly free: number }, dt: number, now: boolean, clock: number): void {
    const tide = state !== null && isTide(state), goal = tide ? state.crisis.slip : 0, wind = !tide || motion.calm || !isFalling(state) ? 0 : isHigh(state) ? HIGH : 1, step = now ? 1 : dt * PACE;
    this.#slip += Math.max(-step, Math.min(step, goal - this.#slip));
    this.#flow = now ? wind : this.#flow + Math.max(-dt, Math.min(dt, wind - this.#flow));
    this.#way += Math.max(0, clock - this.#clock) * FLOW * this.#flow;
    this.#clock = clock;
    const [x, y] = HANGS[skyOf(state?.condition ?? null)] ?? [0.5, 0.2], cover = Math.max(screen.width / 390, screen.height / 844), wide = 390 * cover, high = 844 * cover, size = 1 + (GROWS - 1) * this.#slip;
    // It also comes down from behind the header, as far as the picture still reaches the top of the screen.
    const left = (screen.width - wide) / 2, down = Math.max(0, Math.min((size - 1) * y * high, (room.top + room.free * 0.25 - y * high) * Math.min(1, this.#slip * 1.5)));
    const planet = { x: left + x * wide, y: y * high + down };
    sky.width = wide * size;
    sky.height = high * size;
    sky.position.set(planet.x - x * wide * size, planet.y - y * high * size);
    this.view.visible = this.#flow > 0;
    if (this.view.visible) this.#stream(planet, screen.width, room);
  }

  /** Everything loose goes to the planet in straight lines, and grows smaller on its way. Each line leads through a point of what can be seen, so that no part of the sky is empty. */
  #stream(planet: { readonly x: number; readonly y: number }, wide: number, { top, free }: { readonly top: number; readonly free: number }): void {
    const place = (n: number, pace: number): { x: number; y: number; dx: number; dy: number; near: number; seen: number } => {
      const px = lane(n) * wide - planet.x, py = top + ((n * 0.7548776) % 1) * free - planet.y, off = Math.max(1, Math.sqrt(px * px + py * py)), dx = px / off, dy = py / off;
      const part = (n * 0.377 + this.#way * pace) % 1, far = Math.max(0, off + (0.5 - part) * wide);
      return { x: planet.x + dx * far, y: planet.y + dy * far, dx, dy, near: Math.min(1, far / wide), seen: Math.min(1, part * 5, (1 - part) * 5, far / 60) * Math.min(1, this.#flow) };
    };
    this.#dust.clear();
    for (let n = 0; n < DUST; n += 1) {
      const { x, y, dx, dy, near, seen } = place(n, 0.8 + 0.6 * lane(n * 7)), long = (10 + 26 * near) * (0.6 + 0.4 * this.#flow);
      this.#dust.moveTo(x, y).lineTo(x + dx * long, y + dy * long).stroke({ color: 0xf4ead8, width: 0.7 + 1.1 * near, alpha: 0.55 * seen, cap: 'round' });
    }
    this.#stones.forEach((stone, n) => {
      const { x, y, near, seen } = place(n * 3 + 1, 0.7 + 0.4 * lane(n * 5));
      stone.position.set(x, y);
      stone.width = stone.height = (6 + 20 * lane(n * 11)) * (0.35 + near);
      stone.rotation = n + this.#way * (n % 2 === 0 ? 3 : -3);
      stone.alpha = seen;
    });
  }
}
