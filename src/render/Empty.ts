/** What is to be seen where all of Concord is ours: a small bag over the building whose crew has had enough, and now and then a light on a rock that was thought empty. */
import { Container, Graphics, Sprite } from 'pixi.js';
import type { Point } from '@game/board';
import { crewOf } from '@game/owned';
import type { Building, GameState } from '@game/state';
import type { Art } from './art';
import { Lights } from './Lights';
import { motion } from './motion';

const ROCK = { x: 150, y: -212, size: 58 } as const, GREY = 0x6a7086;
/** Beside the sign for a building that has stopped. */
const BAG = { x: 21, y: -50 } as const;

export class Empty {
  /** The rock, for behind ours. */
  readonly far = new Container();
  readonly bag = new Graphics();
  readonly #lights: Lights;
  #time = 0;

  constructor(art: Art) {
    this.#lights = new Lights(art.glow);
    const body = new Sprite();
    body.anchor.set(0.5);
    body.position.set(ROCK.x, ROCK.y);
    body.tint = GREY;
    body.visible = false;
    art.later('map-rock-3').then((picture) => { if (body.destroyed) return; body.texture = picture; body.width = ROCK.size; body.height = (ROCK.size * picture.height) / picture.width; body.visible = true; }, () => undefined);
    this.far.addChild(body, this.#lights.view);
    this.bag.circle(0, 0, 11).fill({ color: 0x10131c, alpha: 0.92 }).stroke({ color: 0xffb347, width: 1.8 })
      .roundRect(-6, -2.5, 12, 8, 1.6).fill(0xffb347).roundRect(-2.6, -5.6, 5.2, 4, 1.2).stroke({ color: 0xffb347, width: 1.6 }).rect(-0.8, -2.5, 1.6, 8).fill(0x10131c);
  }

  update(state: GameState, dt: number, spot: (cell: number) => Point): void {
    const { light, answer } = state.owned, crew: Building | undefined = answer === null ? crewOf(state) : undefined;
    this.bag.visible = crew !== undefined;
    if (crew !== undefined) { const { x, y } = spot(crew.cell); this.bag.position.set(x + BAG.x, y + BAG.y); }
    this.#time += dt;
    this.#lights.begin();
    if (light !== null) {
      // It comes and goes until somebody is there.
      const on = light.back !== null || motion.calm ? 1 : 0.6 + 0.4 * Math.sin(this.#time * 1.7);
      this.#lights.spot(ROCK.x - 6, ROCK.y + 3, 40, 0xffd9a0, 0.75 * on);
      this.#lights.spot(ROCK.x - 6, ROCK.y + 3, 13, 0xffffff, 0.9 * on);
    }
    this.#lights.end();
  }
}
