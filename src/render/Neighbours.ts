/** The other pieces of Concord, close beside ours in the sky: each with a lamp in its own colour that is on while its people trade, and small ships on their way over and back. */
import { Container, Sprite } from 'pixi.js';
import type { Point } from '@game/board';
import { isPatches, PEOPLES, staysHome, type People } from '@game/patches';
import type { GameState } from '@game/state';
import type { Art } from './art';
import { dim, DUSK, Gloom } from './gloom';
import { Lights } from './Lights';
import { motion } from './motion';
import type { MapArt } from './pictures';

interface Place extends Point { readonly look: MapArt; readonly size: number; readonly lamp: number }
const PLACES: Readonly<Record<People, Place>> = {
  hollum: { x: -174, y: -200, look: 'map-rock-3', size: 62, lamp: 0xffb648 },
  us: { x: -112, y: -219, look: 'map-rock-1', size: 42, lamp: 0x6ff0ac },
  kryll: { x: 110, y: -219, look: 'map-rock-2', size: 46, lamp: 0xff6a58 },
  grund: { x: 176, y: -194, look: 'map-rock-4', size: 62, lamp: 0x9cc0ff },
};
/** Windows beside the lamp, from the middle of a rock and for one as wide as 1. */
const WINDOWS = [{ x: -0.2, y: 0.08 }, { x: -0.1, y: 0.16 }, { x: 0.18, y: 0.1 }, { x: 0.08, y: -0.16 }] as const;
/** Where the small ships go: behind the edge of our rock. */
const OURS = { x: 0, y: -128 } as const;
/** Seconds for one way, and how long it waits at the end. */
const WAY = 11, REST = 3;

export class Neighbours {
  readonly view = new Container();
  readonly #lights: Lights;
  readonly #rocks: readonly { readonly who: People; readonly body: Sprite; readonly gloom: Gloom }[];
  #time = 0;

  constructor(art: Art, state: GameState) {
    this.#lights = new Lights(art.glow);
    this.#rocks = PEOPLES.map((who) => {
      const { x, y, look, size } = PLACES[who], body = new Sprite();
      body.anchor.set(0.5);
      body.position.set(x, y);
      body.visible = false;
      art.later(look).then((picture) => { if (body.destroyed) return; body.texture = picture; body.width = size; body.height = (size * picture.height) / picture.width; body.visible = true; }, () => undefined);
      this.view.addChild(body);
      return { who, body, gloom: new Gloom(staysHome(state, who)) };
    });
    this.view.addChild(this.#lights.view);
  }

  update(state: GameState, dt: number): void {
    this.view.visible = isPatches(state);
    if (!this.view.visible) return;
    this.#time += dt;
    this.#lights.begin();
    this.#rocks.forEach(({ who, body, gloom }, n) => {
      const { x, y, size, lamp } = PLACES[who], dark = gloom.update(staysHome(state, who), dt), lit = 1 - dark;
      body.tint = dim(DUSK.ground, dark);
      if (lit <= 0) return;
      for (const window of WINDOWS) this.#lights.spot(x + window.x * size, y + window.y * size, 7, 0xffd9a0, 0.8 * lit);
      this.#lights.spot(x, y - size * 0.02, size * 0.62, lamp, 0.75 * lit);
      this.#lights.spot(x, y - size * 0.02, size * 0.2, 0xffffff, 0.9 * lit);
      if (!motion.calm) this.#cross({ x, y }, lamp, lit, this.#time + n * 7.3);
    });
    this.#lights.end();
  }
  /** One small ship over to us and back, no more than its engine and its lamp from so far away. */
  #cross(from: Point, tint: number, lit: number, time: number): void {
    const at = time % (2 * (WAY + REST)), back = at >= WAY + REST, along = Math.min(1, (at - (back ? WAY + REST : 0)) / WAY), part = along * along * (3 - 2 * along), way = back ? 1 - part : part;
    const x = from.x + (OURS.x - from.x) * way, y = from.y + (OURS.y - from.y) * way - 14 * Math.sin(Math.PI * way), bright = lit * Math.min(1, 6 * along, 6 * (1 - along)), behind = back ? 1 : -1;
    if (bright <= 0) return;
    this.#lights.beam({ x, y }, { x: x + behind * (OURS.x - from.x) * 0.07, y: y + behind * (OURS.y - from.y) * 0.07 }, 5, tint, 0.7 * bright);
    this.#lights.spot(x, y, 8, 0xffffff, bright);
  }
}
