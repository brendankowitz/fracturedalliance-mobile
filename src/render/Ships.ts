/** Ships in the sky over a rock: flames, trails, shields, hull bars, lamps that warn, and wrecks that tumble. */
import { Container, Sprite, Texture } from 'pixi.js';
import { FLAT, type Point } from '@game/board';
import { BROADSIDE, markOf } from '@game/contempt';
import { cruise, fitted, lookOf, WAR } from '@game/hulls';
import { ALTITUDE } from '@game/raid';
import type { Colony, GameState, Rival, Ship } from '@game/state';
import type { Art } from './art';
import type { Effects } from './Effects';
import type { Lights } from './Lights';
import { motion } from './motion';
import { Turned } from './Turned';

/** How far apart the points of a trail are, and how many there are. */
const TRAIL = { every: 7, points: 9 } as const;
/** How much bigger the closing ship of the recall is than its escorts. */
export const CLOSER = 1.9;
/** Seconds a wreck falls. */
const FALLS = 1.5;

interface Shown { readonly turned: Turned; readonly bubble: Sprite; readonly back: Sprite; readonly bar: Sprite; readonly trail: Point[]; ripple: number; smoke: number; vx: number; vy: number }
interface Wreck { readonly turned: Turned; heading: number; readonly turn: number; readonly vx: number; vy: number; x: number; y: number; age: number; smoke: number }

export class Ships {
  readonly shadows = new Container();
  readonly view = new Container();
  /** Shields shine and ships do not. Apart, a fleet of them is two orders to the graphics chip. */
  readonly #solid = new Container();
  readonly #bubbles = new Container();
  readonly #art: Art;
  readonly #effects: Effects;
  readonly #shown = new Map<number, Shown>();
  #wrecks: Wreck[] = [];

  constructor(art: Art, effects: Effects) { this.#art = art; this.#effects = effects; this.view.addChild(this.#solid, this.#bubbles); }

  #raise(ship: Ship, helper: Rival | null, closer: boolean): Shown {
    const look = lookOf(ship, helper), turned = new Turned(this.#art, look, WAR[look].scale * (closer ? CLOSER : 1)), size = WAR[look].size;
    const bubble = new Sprite(this.#art.bubble), back = new Sprite(Texture.WHITE), bar = new Sprite(Texture.WHITE);
    bubble.anchor.set(0.5);
    bubble.blendMode = 'add';
    bubble.tint = 0x7fd8ff;
    bubble.width = size * 3;
    bubble.height = size * 2.6;
    back.tint = 0x05070c;
    back.alpha = 0.75;
    this.shadows.addChild(turned.shadow);
    this.#solid.addChild(turned.view, back, bar);
    this.#bubbles.addChild(bubble);
    return { turned, bubble, back, bar, trail: [], ripple: 0, smoke: 0, vx: 0, vy: 0 };
  }
  #drop(shown: Shown): void { for (const gone of [shown.turned.shadow, shown.bubble, shown.back, shown.bar]) gone.destroy(); }

  /** A shield has taken a hit. */
  ripple(id: number): void { const shown = this.#shown.get(id); if (shown !== undefined) shown.ripple = 1; }
  /** Shot down. The ship itself goes on falling for a while, but only here. */
  down(id: number): void {
    const shown = this.#shown.get(id);
    if (shown === undefined) return;
    this.#shown.delete(id);
    this.#drop(shown);
    const { x, y } = shown.turned.view;
    // The gunship has already come apart in the sky.
    if (shown.turned.name === 'contempt') { shown.turned.view.destroy({ children: true }); return; }
    this.#wrecks.push({ turned: shown.turned, x, y, vx: shown.vx * 0.7, vy: shown.vy * 0.7, heading: Math.atan2(shown.vy / FLAT, shown.vx), turn: (id % 2 === 0 ? 1 : -1) * (motion.calm ? 1 : 7), age: 0, smoke: 0 });
  }
  clear(): void {
    for (const shown of this.#shown.values()) { this.#drop(shown); shown.turned.view.destroy({ children: true }); }
    for (const { turned } of this.#wrecks) turned.view.destroy({ children: true });
    this.#shown.clear();
    this.#wrecks = [];
  }

  draw(state: GameState, colony: Colony, part: number, dt: number, bars: boolean, below: Lights, above: Lights): void {
    for (const [id, shown] of this.#shown) {
      if (colony.ships.some((ship) => ship.id === id)) continue;
      this.#drop(shown);
      shown.turned.view.destroy({ children: true });
      this.#shown.delete(id);
    }
    for (const ship of colony.ships) {
      let shown = this.#shown.get(ship.id);
      if (shown === undefined) { shown = this.#raise(ship, state.relations.helper, ship.id === state.crisis.closer); this.#shown.set(ship.id, shown); }
      this.#pose(state, colony, ship, shown, part, dt, bars, below, above);
    }
    this.#fall(dt, above);
  }

  #pose(state: GameState, colony: Colony, ship: Ship, shown: Shown, part: number, dt: number, bars: boolean, below: Lights, above: Lights): void {
    const { turned, trail } = shown, closer = ship.id === state.crisis.closer, step = (ship.speed / 30) * part, heading = ship.heading + ship.spin * part, look = lookOf(ship, state.relations.helper), size = WAR[look].size * (closer ? CLOSER : 1);
    const x = ship.x + Math.cos(heading) * step, ground = (ship.y + Math.sin(heading) * step) * FLAT, y = ground - ALTITUDE, enemy = ship.side !== 'us';
    turned.pose(x, y, heading);
    shown.vx = Math.cos(heading) * ship.speed;
    shown.vy = Math.sin(heading) * ship.speed * FLAT;
    // The shadow only falls on the rock, not on space.
    turned.shadow.position.set(x, ground);
    turned.shadow.alpha = Math.max(0, 0.5 - Math.max(0, Math.abs(ship.x) + Math.abs(ship.y) - 170) / 70);

    // Flames grow as it speeds up, and shrink as it brakes into a turn.
    const pace = ship.speed / cruise(state, ship), push = ship.mode === 'dying' ? 0 : Math.max(0.15, Math.min(1.6, (pace - 0.55) * 1.7)) + fitted(ship.parts, 'overdrive') * 0.35;
    turned.burn(below, push, motion.calm ? 0 : Math.random() * 0.25);
    this.#trail(trail, turned.spot(-0.6, 0, 0.15), push, ship.side === 'us' ? 0x5fb8ff : enemy ? 0xff6a3a : 0xffb060, size, below);

    shown.ripple = Math.max(0, shown.ripple - dt * 2.4);
    shown.bubble.visible = ship.shield > 0 || shown.ripple > 0;
    shown.bubble.position.set(x, y);
    shown.bubble.alpha = 0.2 + shown.ripple * 0.8;

    const whole = Math.max(0, ship.hp / ship.most), told = bars && (enemy || whole < 1), wide = look === 'contempt' || closer ? 96 : 30, top = y - size - 14;
    shown.back.visible = shown.bar.visible = told && ship.mode !== 'dying';
    shown.back.position.set(x - wide / 2 - 1, top - 1);
    shown.back.width = wide + 2;
    shown.back.height = 6;
    shown.bar.position.set(x - wide / 2, top);
    shown.bar.width = Math.max(1, wide * whole);
    shown.bar.height = 4;
    shown.bar.tint = enemy ? 0xff5a44 : 0x6ff0b0;

    if (whole < 0.45) {
      shown.smoke += dt * 9;
      if (shown.smoke > 1) { shown.smoke = 0; this.#effects.puff(x, y, 20, 0.9, 12); }
    }
    if (look === 'contempt') this.#lamps(colony, ship, turned, above);
  }

  /** A ribbon of light behind the engines, that keeps its place in the sky while the ship curves away. */
  #trail(trail: Point[], here: Point, push: number, tint: number, size: number, lights: Lights): void {
    const last = trail[0];
    if (last === undefined || (last.x - here.x) ** 2 + (last.y - here.y) ** 2 > TRAIL.every ** 2) { trail.unshift(here); if (trail.length > TRAIL.points) trail.pop(); }
    let from = here;
    trail.forEach((to, n) => {
      const left = 1 - n / TRAIL.points;
      if (n > 0) lights.beam(from, to, 3 + size * 0.22 * left, tint, 0.34 * left * Math.min(1, push + 0.3));
      from = to;
    });
  }

  /** The gunship tells everybody what it is about to do. Lamps, then a red line to its mark, then the guns, and then its vents glow. */
  #lamps(colony: Colony, ship: Ship, turned: Turned, lights: Lights): void {
    const time = performance.now() / 1000, beat = motion.calm ? 1 : 0.65 + 0.35 * Math.sin(time * 16);
    if (ship.charge > 0) {
      const to = markOf(colony, ship), ready = 1 - Math.max(0, ship.charge - BROADSIDE.shots * BROADSIDE.apart) / BROADSIDE.warns, nose = turned.spot(1.8, 0, 0.2);
      for (const side of [0.13, -0.13]) { const lamp = turned.spot(1.75, side, 0.2); lights.spot(lamp.x, lamp.y, 26 + 34 * ready, 0xff2030, beat); lights.spot(lamp.x, lamp.y, 12 + 10 * ready, 0xffffff, ready); }
      if (to !== null) {
        lights.beam(nose, to, 4 + 5 * ready, 0xff2a3c, (0.35 + 0.5 * ready) * beat);
        lights.spot(to.x, to.y, 60 - 26 * ready, 0xff2a3c, 0.7 * beat);
      }
    }
    if (ship.vent > 0) for (const [ahead, right] of [[-0.35, 0.42], [-0.35, -0.42], [-0.75, 0.3], [-0.75, -0.3]] as const) {
      const vent = turned.spot(ahead, right, 0.45), left = Math.min(1, ship.vent / 25);
      lights.spot(vent.x, vent.y, 46 * left, 0xffa02a, beat * left);
      lights.spot(vent.x, vent.y, 18 * left, 0xfff0b0, left);
    }
  }

  #fall(dt: number, lights: Lights): void {
    for (const wreck of this.#wrecks) {
      wreck.age += dt;
      wreck.vy += 70 * dt;
      wreck.x += wreck.vx * dt;
      wreck.y += wreck.vy * dt;
      wreck.heading += wreck.turn * dt;
      wreck.turned.pose(wreck.x, wreck.y, wreck.heading);
      wreck.turned.body.tint = 0x8a6a5c;
      wreck.turned.view.alpha = Math.min(1, (FALLS - wreck.age) * 5);
      lights.spot(wreck.x, wreck.y, 34, 0xff7a2a, 0.75);
      wreck.smoke += dt * 22;
      if (wreck.smoke > 1) { wreck.smoke = 0; this.#effects.puff(wreck.x, wreck.y, 26, 1, 14); }
      if (wreck.age < FALLS) continue;
      this.#effects.boom(wreck.x, wreck.y, 17);
      wreck.turned.shadow.destroy();
      wreck.turned.view.destroy({ children: true });
    }
    this.#wrecks = this.#wrecks.filter(({ age }) => age < FALLS);
  }
}
