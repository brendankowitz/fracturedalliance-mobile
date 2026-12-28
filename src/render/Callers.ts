/** The ships of the four peoples, side by side at the dock, in the belt where no hauler comes. */
import { Container } from 'pixi.js';
import { isPatches, PEOPLES, type People } from '@game/patches';
import type { GameState } from '@game/state';
import { hauler } from '@game/trade';
import type { Art, Turning } from './art';
import { motion } from './motion';
import type { Lights } from './Lights';
import { haulerPose } from './paths';
import { Turned } from './Turned';

const LOOKS: Readonly<Record<People, Turning>> = { kryll: 'raider', hollum: 'odo', grund: 'grund', us: 'freighter' };
/** All four have to fit side by side over the rock of a phone. */
const SIZES: Readonly<Record<People, number>> = { kryll: 0.9, hollum: 0.85, grund: 0.72, us: 0.72 };
/** How far from the middle of the dock each lies: two by two, and when all four are here, with the smallest at the edge of the screen. */
const PAIR = [-52, 56], ALL: Readonly<Record<People, number>> = { hollum: -128, grund: -50, us: 34, kryll: 104 };

/** Who was here last in each round. The state knows of the next ones as soon as these cast off, and whoever looks at the belt meanwhile and comes back finds a new picture of the dock. */
const HERE = new WeakMap<GameState, readonly People[]>();

export class Callers {
  readonly view = new Container();
  readonly #art: Art;
  readonly #ships = new Map<People, Turned>();
  constructor(art: Art) { this.#art = art; }

  draw(state: GameState, part: number, flames: Lights): void {
    const pose = isPatches(state) ? haulerPose(state, part) : null, clock = hauler(state), leaving = !clock.docked && clock.sinceLeft < clock.ticks;
    if (!leaving) HERE.set(state, state.patches.orders.flatMap(({ who }) => who ?? PEOPLES));
    const here = HERE.get(state) ?? [];
    for (const [who, ship] of this.#ships) ship.view.visible = pose !== null && here.includes(who);
    if (pose === null) return;
    here.forEach((who, n) => {
      let ship = this.#ships.get(who);
      if (ship === undefined) { ship = new Turned(this.#art, LOOKS[who], SIZES[who]); this.#ships.set(who, ship); this.view.addChild(ship.view); }
      ship.pose(pose.x + (here.length > 2 ? ALL[who] : PAIR[n] ?? 0), pose.y + (n % 2) * 10, pose.heading);
      ship.burn(flames, pose.thrust, motion.calm ? 0 : Math.random() * 0.25);
    });
  }
}
