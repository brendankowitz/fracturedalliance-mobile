/** Anything baked from every side: ships, haulers and missiles. It points where it is going to a hair, though its picture only turns in steps. */
import { Container, Sprite, Texture } from 'pixi.js';
import { FLAT, TAU, turnBetween, type Point } from '@game/board';
import { DOCKING, frameFor, TURNING, type Art, type Turning } from './art';
import type { Lights } from './Lights';

/** How far a circle on the ground is squashed by the camera that took the pictures. */
const SQUASH = 0.788, LIFT = 0.616, MODEL = 45.25, STEP = TAU / 24;

/** Where each engine is on the model, ahead, to the right and up, and how big its flame is. */
const JETS: Partial<Readonly<Record<Turning, readonly (readonly [number, number, number, number])[]>>> = {
  scout: [[-0.5, 0, 0.1, 0.8]],
  raider: [[-0.5, 0.14, 0.12, 0.8], [-0.5, -0.14, 0.12, 0.8]],
  fighter: [[-0.615, 0.15, 0.17, 0.8], [-0.615, -0.15, 0.17, 0.8]],
  bastion: [[-1.395, 0.19, 0.26, 1.1], [-1.395, -0.19, 0.26, 1.1], [-1.215, 0.56, 0.18, 0.8], [-1.215, -0.56, 0.18, 0.8]],
  odo: [[-0.855, 0.13, 0.2, 1.1], [-0.835, -0.16, 0.2, 0.6]],
  grund: [[-1.215, 0.24, 0.2, 1.1], [-1.215, -0.24, 0.2, 1.1]],
  ferry: [[-0.72, 0.33, 0.18, 0.7], [-0.72, -0.33, 0.18, 0.7]],
  helion: [[-0.655, 0.56, 0.17, 0.7], [-0.655, -0.56, 0.17, 0.7], [-0.835, 0.1, 0.19, 0.8], [-0.835, -0.1, 0.19, 0.8]],
  contempt: [[-1.18, 0.26, 0.29, 1.5], [-1.18, -0.26, 0.29, 1.5], [-1.02, 0.5, 0.28, 1], [-1.02, -0.5, 0.28, 1]],
  gunship: [[-1.1, 0.2, 0.2, 1.3], [-1.1, -0.2, 0.2, 1.3]],
  freighter: [[-1.46, 0.2, 0.2, 1.1], [-1.46, -0.2, 0.2, 1.1], [-0.53, 0.65, 0.16, 0.7], [-0.53, -0.65, 0.16, 0.7]],
  hauler: [[-1.3, 0.3, 0.2, 1.2], [-1.3, -0.3, 0.2, 1.2]], docking: [[-1.3, 0.3, 0.2, 1.2], [-1.3, -0.3, 0.2, 1.2]],
};
const WARM: readonly Turning[] = ['raider', 'gunship', 'odo', 'contempt'];

/** The picture nearest to a heading, and the heading it was taken at. */
export function pictureOf(name: Turning, heading: number): { readonly frame: number; readonly taken: number } {
  if (name !== 'docking') { const frame = frameFor(heading); return { frame, taken: frame * STEP }; }
  const { first, step, count } = DOCKING, frame = Math.max(0, Math.min(count - 1, Math.round((heading - first) / step)));
  return { frame, taken: first + frame * step };
}

export class Turned {
  readonly view = new Container();
  readonly shadow: Sprite;
  readonly body: Sprite;
  readonly name: Turning;
  readonly #art: Art;
  readonly #scale: number;
  /** How the picture shown now is turned: the heading it was taken at, and how much it is tilted beyond that. */
  #taken = 0;
  #tilt = 0;

  constructor(art: Art, name: Turning, scale = 1) {
    const size = TURNING[name];
    this.#art = art;
    this.name = name;
    this.#scale = scale;
    this.body = new Sprite(art.turning(name)[0] ?? Texture.EMPTY);
    this.body.anchor.set(size.x / size.width, size.y / size.height);
    this.body.width = size.width * scale;
    this.body.height = size.height * scale;
    this.shadow = new Sprite(art.glow);
    this.shadow.anchor.set(0.5);
    this.shadow.tint = 0x000000;
    this.shadow.width = size.width * scale * 0.85;
    this.shadow.height = size.width * scale * 0.5;
    this.view.addChild(this.body);
  }

  /** Points it along a heading on the ground, as it looks from where we are. */
  pose(x: number, y: number, heading: number): void { this.point(x, y, Math.atan2(Math.sin(heading) * FLAT, Math.cos(heading))); }
  /** Points it along an angle in the picture. With `slack` it holds on to the picture it has for so much longer, so that one that hardly turns does not flicker between two. */
  point(x: number, y: number, angle: number, slack = 0): void {
    const size = TURNING[this.name], frames = this.#art.turning(this.name), heading = Math.atan2(Math.sin(angle) / SQUASH, Math.cos(angle));
    const { frame, taken } = pictureOf(this.name, slack > 0 && Math.abs(turnBetween(this.#taken, heading)) < STEP / 2 + slack ? this.#taken : heading);
    this.#taken = taken;
    const off = angle - Math.atan2(Math.sin(this.#taken) * SQUASH, Math.cos(this.#taken));
    this.#tilt = Math.atan2(Math.sin(off), Math.cos(off));
    this.view.position.set(x, y);
    this.body.texture = frames[frame] ?? this.body.texture;
    this.body.rotation = this.#tilt;
    // A sheet that has only just arrived has another size than nothing had.
    this.body.width = size.width * this.#scale;
    this.body.height = size.height * this.#scale;
  }
  /** Where a point of the model is in the picture. */
  spot(ahead: number, right: number, up: number): Point {
    const unit = MODEL * this.#scale, c = Math.cos(this.#taken), s = Math.sin(this.#taken);
    const x = unit * (ahead * c - right * s), y = unit * (SQUASH * (ahead * s + right * c) - LIFT * up), ct = Math.cos(this.#tilt), st = Math.sin(this.#tilt);
    return { x: this.view.x + x * ct - y * st, y: this.view.y + x * st + y * ct };
  }
  /** Flames out of the back of every engine. The hauler's grow out of nothing at the dock, and die down to it. They fade with the ship. */
  burn(lights: Lights, thrust: number, flicker: number): void {
    if (thrust <= 0) return;
    const tint = WARM.includes(this.name) ? 0xff7a2a : 0x59b4ff, grown = this.name === 'docking' ? Math.min(1, thrust * 4) : 1, bright = 0.9 * this.view.alpha;
    for (const [ahead, right, up, size] of JETS[this.name] ?? []) {
      const long = (0.32 + 0.42 * thrust) * grown * size * (1 + flicker), root = this.spot(ahead, right, up), tip = this.spot(ahead - long, right, up), wide = 15 * size * this.#scale;
      lights.beam(root, tip, wide, tint, bright);
      lights.beam(root, this.spot(ahead - long * 0.45, right, up), wide * 0.55, 0xffffff, bright);
    }
  }
}
