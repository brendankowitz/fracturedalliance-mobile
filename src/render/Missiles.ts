/** Everything with a warhead: missiles climbing out of a silo, falling on a rock, and the small ones that ships fire at each other. */
import { Container, Sprite } from 'pixi.js';
import { FLAT, ground, type Point } from '@game/board';
import { fallAt, LAUNCH, type Warhead } from '@game/barrage';
import { missesUs } from '@game/move';
import { ALTITUDE, inPicture } from '@game/raid';
import type { Colony, GameState } from '@game/state';
import type { Art, Turning } from './art';
import type { Effects } from './Effects';
import type { Lights } from './Lights';
import { motion } from './motion';
import { Turned } from './Turned';

/** The colour each warhead is marked with, here and on the panel. */
export const WARHEAD_TINT: Readonly<Record<Warhead, number>> = { blast: 0xff7a4a, scatter: 0xffc24a, burner: 0xff4a2a, breaker: 0xc58cff, decoy: 0x7fe0d0 };
/** From the middle of a missile to its nozzle, in the picture. */
const TAIL = 26;

interface Shown { readonly turned: Turned; readonly plume: Sprite; seen: boolean; smoke: number }

export class Missiles {
  readonly view = new Container();
  /** What shines apart from what is solid, so that a full barrage is still two orders to the graphics chip. */
  readonly #plumes = new Container();
  readonly #bodies = new Container();
  /** Rings on the ground, for everything that is on its way here. */
  readonly marks = new Container();
  readonly #art: Art;
  readonly #effects: Effects;
  readonly #shown = new Map<string, Shown>();
  readonly #rings: Sprite[] = [];
  #time = 0;

  constructor(art: Art, effects: Effects) { this.#art = art; this.#effects = effects; this.view.addChild(this.#plumes, this.#bodies); }

  clear(): void {
    for (const shown of this.#shown.values()) this.#drop(shown);
    this.#shown.clear();
  }

  #drop({ turned, plume }: Shown): void { turned.shadow.destroy(); plume.destroy(); turned.view.destroy({ children: true }); }

  /** `low`: whatever we launch leaves by the sides, because something is written across the sky. */
  draw(state: GameState, colony: Colony, part: number, dt: number, low: boolean, lights: Lights): void {
    this.#time += dt;
    for (const shown of this.#shown.values()) shown.seen = false;
    for (const missile of colony.missiles) {
      const age = missile.age + part;
      if (age <= 0) continue;
      const path = (p: number): Point => { const at = fallAt(missile, p); return inPicture(at, at.high); }, p = Math.min(1, age / missile.life);
      this.#fly(`m${missile.id}`, missile.warhead, path(p), path(p + 0.01), 0.92, 1, dt, lights);
    }
    this.#launch(state, colony, part, dt, low, lights);
    for (const rocket of colony.rockets) {
      if (rocket.age <= 0) continue;
      const step = (rocket.speed / 30) * part, x = rocket.x + Math.cos(rocket.heading) * step, y = (rocket.y + Math.sin(rocket.heading) * step) * FLAT - ALTITUDE;
      this.#fly(`r${rocket.id}`, 'blast', { x, y }, { x: x + Math.cos(rocket.heading), y: y + Math.sin(rocket.heading) * FLAT }, 0.42, 0.42, dt, lights);
    }
    for (const [id, shown] of this.#shown) {
      if (shown.seen) continue;
      this.#drop(shown);
      this.#shown.delete(id);
    }
    this.#mark(state, colony);
  }

  /** Straight up out of the silo, slowly, and then over and away. Worked out from the time since the launch, so nothing has to remember it. */
  #launch(state: GameState, colony: Colony, part: number, dt: number, low: boolean, lights: Lights): void {
    const silos = colony.buildings.filter((b) => b.kind === 'silo');
    for (const journey of state.belt.journeys) {
      if (journey.kind !== 'missiles' || journey.from !== colony.rock || silos.length === 0) continue;
      journey.load.shots.forEach(({ warhead }, n) => {
        const age = state.tick + part - journey.left - n * LAUNCH.apart, silo = silos[n % silos.length];
        if (age < 0 || age > LAUNCH.climb || silo === undefined) return;
        const base = inPicture(ground(silo.cell), 30), lean = n % 2 === 0 ? 1 : -1;
        const path = (p: number): Point => ({ x: base.x + lean * (low ? 380 : 330) * p ** (low ? 2 : 2.7), y: base.y - 30 * p - (low ? 300 * p ** 1.5 : 480 * p ** 2.1) }), p = age / LAUNCH.climb;
        if (p < 0.28) { this.#effects.puff(base.x + (Math.random() - 0.5) * 16, base.y + 16, 26, 1.1, 8); lights.spot(base.x, base.y + 10, 90 * (1 - p * 3), 0xffa040, 0.8); }
        this.#fly(`l${journey.id}-${n}`, warhead, path(p), path(p + 0.01), 0.8, 0.9, dt, lights);
      });
    }
  }

  #fly(id: string, look: Turning, at: Point, next: Point, scale: number, plume: number, dt: number, lights: Lights): void {
    let shown = this.#shown.get(id);
    if (shown === undefined) {
      const turned = new Turned(this.#art, look, scale), tail = new Sprite();
      tail.anchor.set(0.5, 0.04);
      tail.blendMode = 'add';
      this.#plumes.addChild(tail);
      this.#bodies.addChild(turned.view);
      shown = { turned, plume: tail, seen: true, smoke: 0 };
      this.#shown.set(id, shown);
    }
    shown.seen = true;
    const angle = Math.atan2(next.y - at.y, next.x - at.x), c = Math.cos(angle), s = Math.sin(angle), frames = this.#art.strip('trail', 8);
    shown.turned.point(at.x, at.y, angle);
    const frame = frames[Math.floor(this.#time * 16 + shown.turned.view.x) % 8] ?? frames[0];
    if (frame !== undefined) shown.plume.texture = frame;
    shown.plume.visible = frame !== undefined;
    shown.plume.position.set(at.x - c * TAIL * scale, at.y - s * TAIL * scale);
    shown.plume.rotation = angle + Math.PI / 2;
    shown.plume.width = 30 * plume;
    shown.plume.height = 92 * plume;
    const tail = { x: at.x - c * TAIL * scale, y: at.y - s * TAIL * scale };
    lights.spot(tail.x, tail.y, 42 * plume, 0xffa850, 0.9);
    // Smoke stays where it was left.
    shown.smoke += dt * (plume > 0.5 ? 20 : 15);
    if (shown.smoke > 1) { shown.smoke = 0; this.#effects.puff(tail.x - c * 14, tail.y - s * 14, 22 * plume + 5, plume > 0.5 ? 1.3 : 0.7, 6); }
  }

  /** A ring on every cell that something is coming down on, until the last one there has landed. Bright for the whole warning, and faint once they fall, or it would hide what they do. */
  #mark(state: GameState, colony: Colony): void {
    const due = [
      ...state.belt.journeys.flatMap((journey) => (journey.kind === 'missiles' && journey.to === colony.rock && !missesUs(state, journey.id) ? journey.load.shots.map(({ warhead, cell }) => ({ warhead, cell, near: Math.max(0, Math.min(1, 1 - (journey.due - state.tick) / 600)), bright: journey.side === 'us' ? 0.3 : 1 })) : [])),
      ...colony.missiles.map(({ warhead, target }) => ({ warhead, cell: target, near: 1, bright: 0.38 })),
    ].filter((mark, n, all) => all.findIndex(({ cell }) => cell === mark.cell) === n);
    for (let n = this.#rings.length; n < due.length; n += 1) {
      const ring = new Sprite(this.#art.ring);
      ring.anchor.set(0.5);
      this.marks.addChild(ring);
      this.#rings.push(ring);
    }
    this.#rings.forEach((ring, n) => {
      const mark = due[n];
      ring.visible = mark !== undefined;
      if (mark === undefined) return;
      const p = inPicture(ground(mark.cell)), size = (74 - 16 * mark.near) * (1 + (motion.calm ? 0 : 0.09 * Math.sin(this.#time * (4 + 8 * mark.near) + n)));
      ring.position.set(p.x, p.y);
      ring.width = size;
      ring.height = size * FLAT;
      ring.tint = WARHEAD_TINT[mark.warhead];
      ring.alpha = (0.75 + 0.25 * mark.near) * mark.bright;
    });
  }
}
