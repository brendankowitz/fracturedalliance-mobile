/** The harbour as a place: a space dock with four decks of living modules, whose lamps each go on and off by themselves. Baked in the dark, and once with every light: see tools/models/harbour.py. */
import { Container, Rectangle, Sprite, Texture } from 'pixi.js';
import type { Point } from '@game/board';
import type { Street } from '@game/harbour';
import type { GameState } from '@game/state';
import table from '../../../design/art/harbour.json';
import { place, sizeOf, type Art } from '../art';
import { dim, DUSK } from '../gloom';
import { Lights } from '../Lights';
import { motion } from '../motion';
import { Turned } from '../Turned';

/** Where the middle of each berth is, and the ground heading of a ferry that lies there, nose outwards. */
export const BERTHS: readonly Point[] = [{ x: -86, y: 129 }, { x: -135, y: 98 }, { x: -184, y: 68 }];
export const OUTWARDS = (3 * Math.PI) / 4;
/** How large a ferry is here. */
export const FERRY = 0.88;
/** Where the locks of each deck are, from the gate inwards. */
export const LOCKS: readonly Point[] = [{ x: 118, y: -4 }, { x: 76, y: -52 }, { x: 24, y: -86 }, { x: -20, y: -118 }];
/** The horns on the two gateposts. */
export const HORNS: readonly Point[] = [{ x: 64, y: 62 }, { x: 160, y: 2 }];

type Lamp = keyof typeof table.lights;
/** What the harbour is like just now. */
export interface HarbourState { readonly streets: readonly Street[]; /** Whether the gate stands open. */ readonly open: boolean; /** Ferries that lie at the arms. */ readonly ferries: number; /** Whether the light in Odo's kitchen is on. */ readonly kitchen: boolean; /** While the call is held open, everybody who still has their doors shut has turned their lamps down. */ readonly low?: boolean; /** How many of each deck have come out to their doors with a lantern, from 0 to 1. */ readonly out?: readonly number[] }
/** Where it lies from ours while we are at its gate, and how dark it is there. */
export const BESIDE: Point = { x: -262, y: -196 };
export const NIGHT = 0.7;
/** As it is when nobody pushes. */
export function harbourOf({ harbour: { streets, phase, end, settled } }: GameState): HarbourState {
  return { streets, open: streets.every((street) => street === 'open'), ferries: BERTHS.length, kitchen: end !== 'force' || !settled, low: phase === 'line' && !settled, ...(end === 'choice' && settled ? { out: streets.map(() => 1) } : {}) };
}

const GOLD = 0xffc35a;
const chance = (n: number): number => { const far = Math.sin(n * 127.1 + 311.7) * 43758.5453; return far - Math.floor(far); };
const LOW = 0.3;
/** How bright a lamp is, from 0 to 1. What the gate has goes with the first deck. */
function shines(lamp: Lamp, { streets, open, kitchen, low = false }: HarbourState): number {
  const on = (street: Street | undefined): number => (street === 'dark' ? 0 : street === 'lit' && low ? LOW : 1);
  if (lamp === 'kitchen') return Number(kitchen);
  if (lamp === 'gate') return on(streets[0]);
  const doors = lamp.startsWith('doors-'), street = streets[Number(lamp.slice(-1)) - 1];
  return doors ? Number(street === 'open' || street === 'leaving' || (open && street !== 'dark')) : on(street);
}

export class Harbour {
  readonly view = new Container();
  readonly #ground: Sprite;
  readonly #welcome: Sprite;
  readonly #lamps = new Map<Lamp, Sprite>();
  readonly #lit = new Map<Lamp, number>();
  readonly #ferries: readonly Turned[];
  readonly #glows: Lights;
  #open: number | null = null;
  #time = 0;

  constructor(art: Art) {
    const lay = (name: string): Sprite => {
      const sprite = new Sprite(Texture.EMPTY);
      art.later(name).then((texture) => { if (!sprite.destroyed) { sprite.texture = texture; place(sprite, 'home'); } }, () => undefined);
      this.view.addChild(sprite);
      return sprite;
    };
    this.#glows = new Lights(art.glow);
    // They lie lower than the deck, so its edge is in front of them.
    this.#ferries = BERTHS.map(() => new Turned(art, 'ferry', FERRY));
    this.#ground = lay('harbour');
    this.#welcome = lay('harbour-welcome');
    this.#welcome.alpha = 0;
    this.view.addChild(...this.#ferries.map(({ view }) => view));
    const { x, y } = sizeOf('home'), { density, lights } = table;
    for (const [name, [left = 0, top = 0, wide = 0, high = 0, from = 0]] of Object.entries(lights) as [Lamp, number[]][]) {
      const sprite = new Sprite(Texture.EMPTY);
      sprite.blendMode = 'add';
      sprite.position.set(left / density - x, top / density - y);
      sprite.alpha = 0;
      this.#lamps.set(name, sprite);
      this.view.addChild(sprite);
      art.later('harbour-lights').then(({ source }) => {
        if (sprite.destroyed) return;
        sprite.texture = new Texture({ source, frame: new Rectangle(0, from, wide, high) });
        sprite.scale.set(1 / density);
      }, () => undefined);
    }
    this.view.addChild(this.#glows.view);
  }

  /** Everybody who has come out, and what falls out of their doors and windows on the whole street. */
  #people(out: readonly number[]): void {
    out.forEach((much, deck) => {
      const at = LOCKS[deck];
      if (at === undefined || much === 0) return;
      this.#glows.spot(at.x + 8, at.y + 4, 210, GOLD, 0.3 * much);
      this.#glows.spot(at.x - 26, at.y - 14, 150, 0xff9a4a, 0.22 * much);
      for (let n = 0; n < Math.round(much * 12); n += 1) {
        const along = chance(n + deck * 31) - 0.5, x = at.x + along * 120 + 10, y = at.y - along * 74 + 22 * chance(n + deck * 17 + 5) + (motion.calm ? 0 : Math.sin(this.#time * 0.8 + n * 2.1) * 0.7);
        this.#glows.spot(x, y, 13, GOLD, 0.5);
        this.#glows.spot(x, y, 4, 0xfff2d0, 0.9);
      }
    });
  }

  /** `dusk` is how dark it is around, from 0 to 1. Lamps come on and go out slowly, and are as they should be from the first moment. */
  update(state: HarbourState, dusk: number, dt: number): void {
    const first = this.#open === null, near = (from: number, to: number, seconds: number): number => (first || motion.calm ? to : from + (to - from) * (1 - Math.exp(-dt / seconds)));
    this.#open = near(this.#open ?? 0, Number(state.open), 0.8);
    this.#welcome.alpha = this.#open;
    this.#ground.tint = this.#welcome.tint = dim(DUSK.ground, dusk);
    for (const [name, sprite] of this.#lamps) {
      const lit = near(this.#lit.get(name) ?? 0, shines(name, state), 0.7);
      this.#lit.set(name, lit);
      // By day a lamp is there, but it is not what anybody looks at.
      sprite.alpha = lit * (0.35 + 0.65 * dusk);
    }
    this.#time += dt;
    this.#glows.begin();
    this.#people(state.out ?? []);
    // The light of a gate that stands open falls out over the threshold.
    if (this.#open > 0.02) { this.#glows.spot(112, 52, 150, 0xffb45a, 0.5 * this.#open); this.#glows.spot(112, 46, 60, 0xffe6b0, 0.4 * this.#open); }
    this.#ferries.forEach((ferry, n) => {
      const berth = BERTHS[n];
      ferry.view.visible = n < state.ferries;
      if (berth === undefined || !ferry.view.visible) return;
      ferry.pose(berth.x, berth.y, OUTWARDS);
      ferry.body.tint = dim(DUSK.ground, dusk);
      const bow = ferry.spot(0.6, 0, 0.2);
      this.#glows.spot(bow.x, bow.y, 14, 0xfff0c0, 0.6);
    });
    this.#glows.end();
  }
}
