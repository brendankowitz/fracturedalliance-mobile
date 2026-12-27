/** The last that is seen of Odo's boat. It leaves our dock, and a gunship that nobody announced is waiting for it. */
import { Container, Rectangle, Sprite, Texture } from 'pixi.js';
import type { Point } from '@game/board';
import type { Art } from './art';
import type { Effects } from './Effects';
import type { Lights } from './Lights';
import { motion } from './motion';
import { along, MOORING, PARTING, type Pose } from './paths';
import { Turned } from './Turned';

/** Seconds a shot is on its way. */
const FLIES = 0.32;
/** When the gunship has seen enough. It leaves below the wreck, and not over it. */
const STAYS = 10.2;
/** Where the boat would be going, had it been let. */
const boatAt = (age: number): Pose => along(MOORING, { x: -120, y: -150 }, { x: -70, y: -222 }, { x: 150, y: -236 }, (age / 11.4) ** 1.5);
/** It comes no nearer than it has to. */
const gunshipAt = (age: number): Pose => (age < STAYS
  ? along({ x: 300, y: -140 }, { x: 220, y: -150 }, { x: 140, y: -168 }, { x: 74, y: -178 }, 1 - (1 - Math.min(1, Math.max(0, age - 2) / 5)) ** 2)
  : along({ x: 74, y: -178 }, { x: 40, y: -170 }, { x: 10, y: -40 }, { x: -400, y: 10 }, ((age - STAYS) / 5) ** 1.6));
/** How near we are, from 0 to 1: nearer while he waves, and back again once there is nothing to be done. */
const nearness = (age: number): number => { const p = Math.min(1, Math.max(0, (age - 0.6) / 3.6), Math.max(0, (PARTING.over - age) / 2.2)); return p * p * (3 - 2 * p); };

export class Parting {
  readonly view = new Container();
  readonly #boat: Turned;
  readonly #gunship: Turned;
  /** The boat in two halves, once it has been hit: the bow, and the stern. */
  #halves: readonly Sprite[] = [];
  #age = 0;
  #smoke = 0;

  constructor(art: Art) {
    this.#gunship = new Turned(art, 'contempt', 0.85);
    this.#boat = new Turned(art, 'odo');
    this.view.addChild(this.#gunship.view, this.#boat.view);
  }

  /** What to look at, and how closely. We follow him, until there are two to look at. */
  get look(): Point & { readonly near: number } {
    const boat = boatAt(Math.min(this.#age, PARTING.hit)), both = Math.min(1, Math.max(0, (this.#age - 3) / 2.5));
    return { x: boat.x + 34 * both, y: boat.y + 14 * both, near: nearness(this.#age) };
  }
  /** `age` is seconds since it cast off. Returns true when the blow falls. */
  draw(age: number, effects: Effects, below: Lights, above: Lights): boolean {
    const before = this.#age, passes = (at: number): boolean => before < at && age >= at, flicker = motion.calm ? 0 : Math.random() * 0.25;
    this.#age = age;
    const far = gunshipAt(age), boat = boatAt(Math.min(age, PARTING.hit));
    this.#gunship.pose(far.x, far.y, far.heading);
    this.#gunship.burn(below, age < STAYS ? 0.4 : 1, flicker);
    for (const at of PARTING.shots) {
      const p = (age - at) / FLIES;
      if (passes(at)) effects.flash(far.x - 44, far.y - 8, 60, 0xff5060, 0.2);
      if (p < 0 || p > 1) continue;
      const from = { x: far.x - 44, y: far.y - 8 }, on = (q: number): Point => ({ x: from.x + (boat.x - from.x) * q, y: from.y + (boat.y - from.y) * q });
      above.beam(on(Math.max(0, p - 0.35)), on(p), 16, 0xff3a50, 0.9);
      above.beam(on(Math.max(0, p - 0.35)), on(p), 6, 0xfff3d6, 1);
    }
    for (const at of PARTING.shots.slice(0, 1)) if (passes(at + FLIES)) { effects.sparks(boat.x, boat.y, 12, 40, 0xffc46a); effects.puff(boat.x, boat.y, 26, 1.2); }
    if (age < PARTING.hit) {
      this.#boat.pose(boat.x, boat.y, boat.heading);
      this.#boat.burn(below, Math.min(1, age), flicker);
      return false;
    }
    if (this.#halves.length === 0) this.#break(boat, effects);
    this.#drift(boat, age - PARTING.hit, effects, above);
    return passes(PARTING.hit);
  }

  #break({ x, y }: Point, effects: Effects): void {
    const { body, view } = this.#boat, { texture } = body, { frame } = texture;
    view.visible = false;
    effects.blast(x, y, 26);
    effects.boom(x + 16, y - 6, 17);
    // It flies to the right, so the bow is on that side. Both pieces turn about the middle of the boat.
    this.#halves = [0.5, 0].map((left) => {
      const half = new Sprite(new Texture({ source: texture.source, frame: new Rectangle(frame.x + frame.width * left, frame.y, frame.width / 2, frame.height) }));
      half.anchor.set(left === 0 ? 1 : 0, 0.5);
      half.width = body.width / 2;
      half.height = body.height;
      half.tint = 0x8d8790;
      this.view.addChild(half);
      return half;
    });
  }

  /** The halves float apart and turn slowly. A small lamp on one of them goes on blinking, and nobody says anything about it. */
  #drift({ x, y }: Point, since: number, effects: Effects, above: Lights): void {
    const out = 1 - Math.exp(-since * 0.4), smokes = since < 3 && since - this.#smoke > 0.22;
    if (smokes) this.#smoke = since;
    this.#halves.forEach((half, n) => {
      const way = n === 0 ? 1 : -1;
      half.position.set(x + way * 40 * out, y + (n === 0 ? -16 : 12) * out);
      half.rotation = way * 0.55 * out;
      half.alpha = Math.min(1, Math.max(0, (PARTING.over - PARTING.hit - since) / 1.8));
      if (smokes) effects.puff(half.x, half.y, 15, 1.1);
    });
    const [bow] = this.#halves;
    if (bow !== undefined && since > 1.6 && since % 1.3 < 0.4) above.spot(bow.x + 12, bow.y - 6, 20, 0x7ff0d4, bow.alpha);
  }

  destroy(): void {
    for (const half of this.#halves) half.texture.destroy();
    this.view.destroy({ children: true });
  }
}
