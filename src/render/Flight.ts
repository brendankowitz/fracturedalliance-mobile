/** Anvil on its way to a new place, engines burning. The player steers it through three beacons, and somebody goes by. */
import { Application, Container, Graphics, Sprite, Texture } from 'pixi.js';
import { cellOf, ground, type Point } from '@game/board';
import type { Party } from '@game/sides';
import { inPicture } from '@game/raid';
import type { ConditionId } from '@game/rules';
import { sizeOf, type Art, type Turning } from './art';
import { Bells } from './Bells';
import { Joint } from './joining/Joint';
import { Lights } from './Lights';
import { motion } from './motion';
import { along, type Pose } from './paths';
import { skyOf } from './pictures';
import { Turned } from './Turned';

export interface Passer { readonly ship: Turning; readonly many: number }
/** What makes one flight differ from another. Times are in seconds after the start. */
export interface Way {
  /** Whether the war is still to be seen behind us. */
  readonly war: boolean;
  readonly condition: ConditionId | null;
  /** A rock that has become one with ours, and flies along. */
  readonly beside?: { readonly who: Party; readonly how: 'asked' | 'pushed'; readonly at: Point } | null;
  /** Where each beacon hangs, and when the rock gets there. */
  readonly gates: readonly { readonly at: number; readonly x: number }[];
  readonly over: number;
  /** Who goes by, when, and to which side they are going. */
  readonly passer: (Passer & { readonly at: number; readonly side: 1 | -1 }) | null;
}
/** Lights among the loose rocks: lanterns, ore, and old mines. */
const LIGHTS: Readonly<Partial<Record<ConditionId, readonly number[]>>> = { festival: [0xff7ab0, 0xffd36a, 0x7ff0b4, 0x8fb8ff], rush: [0xffb347, 0xc79bff], minefield: [0xff4a3a] };
/** A beacon is a hoop lying flat, seen from above. The rock is about 100 to each side at its widest, so it fits with a little to spare. */
const HOOP = { across: 140, deep: 44, lamps: 10 } as const, SPARE = 44;
/** How it begins, which is also how the scene before the very first one ends: how large the rock is, how far down the screen its middle, and how hard the engines burn. */
export const FLIGHT = { rock: 0.52, middle: 0.6, idle: 0.25 } as const;
/** Seconds from one breath of the engines to the next. Each lasts longer than that, so they never stop. */
export const BREATH = 1;
/** Seconds in which the rest of the picture comes. */
const COMES = 0.8;
/** Two rocks are wider than one. Both are drawn smaller then, and the hoops are larger, so that as much is to spare as before. */
const PAIR = { rock: 0.4, hoop: 1.2 } as const;
const SPEED = 150;
/** How long a ship takes to go by, and how far behind it the next one is. */
const PASSING = 4.6, BEHIND = 0.45, TRAIL = 14;

interface Drift { readonly view: Container; readonly light: Sprite | null; readonly pace: number }

export class Flight {
  readonly #app: Application;
  readonly #art: Art;
  readonly #view = new Container();
  readonly #sky: Sprite;
  readonly #world = new Container();
  readonly #streaks = new Graphics();
  readonly #rock = new Container();
  readonly #bells: Bells;
  #joint: Joint | null = null;
  readonly #drift: Drift[] = [];
  /** Everything that drifts by. */
  readonly #belt = new Container();
  /** The far half of each hoop goes behind the rock and the near half in front, so the rock flies through it. */
  readonly #gates: { readonly far: Graphics; readonly near: Graphics }[];
  readonly #passers: readonly Turned[];
  readonly #flames: Lights;
  /** Behind each ship that goes by. */
  readonly #trails = new Graphics();
  readonly #way: Way;
  #passed = 0;
  #age = 0;
  #x = 0;
  #aim = 0;

  constructor(app: Application, art: Art, way: Way) {
    this.#app = app;
    this.#art = art;
    this.#way = way;
    this.#sky = new Sprite(art.still(way.war ? 'sky-war' : 'sky-home'));
    if (!way.war) art.later(skyOf(way.condition)).then((texture) => { if (!this.#sky.destroyed) this.#sky.texture = texture; }, () => undefined);
    this.#bells = new Bells(art);
    const lights = way.condition === null ? [] : LIGHTS[way.condition] ?? [];
    for (let n = 0; n < 12; n += 1) {
      const view = new Container(), sprite = new Sprite(art.still('pebble-wild')), side = n % 2 === 0 ? -1 : 1, tint = lights[n % lights.length], light = tint === undefined ? null : new Sprite(art.glow);
      sprite.anchor.set(0.5);
      sprite.width = sprite.height = 24 + (n * 37) % 58;
      sprite.rotation = n;
      view.position.set(side * (118 + (n * 53) % 92), -700 + (n * 211) % 1100);
      view.addChild(sprite);
      if (light !== null) { light.anchor.set(0.5); light.tint = tint ?? 0xffffff; light.blendMode = 'add'; light.width = light.height = 62; view.addChild(light); }
      this.#drift.push({ view, light, pace: 0.7 + ((n * 31) % 10) / 12 });
    }
    this.#belt.addChild(...this.#drift.map((d) => d.view));
    // It may be drawn once before it moves.
    this.#streaks.alpha = this.#belt.alpha = 0;
    this.#gates = way.gates.map(() => ({ far: new Graphics(), near: new Graphics() }));
    const { beside = null } = way;
    if (beside !== null) this.#rock.addChild(this.#other(beside));
    this.#rock.addChild(this.#still('home'));
    this.#rock.addChild(this.#bells.view);
    this.#rock.addChild(this.#still('command'));
    this.#rock.scale.set(beside === null ? FLIGHT.rock : PAIR.rock);
    if (beside !== null) {
      this.#joint = new Joint(art, beside.how, beside.at);
      this.#rock.addChild(this.#joint.view);
      // What goes through the hoops is the middle of the two.
      this.#rock.pivot.set(beside.at.x / 2, beside.at.y / 2);
    }
    const { passer } = way;
    this.#flames = new Lights(art.glow);
    this.#passers = passer === null ? [] : Array.from({ length: passer.many }, () => new Turned(art, passer.ship, 0.8));
    for (const { view } of this.#passers) view.visible = false;
    this.#world.addChild(this.#streaks, this.#belt, this.#trails, this.#flames.view, ...this.#passers.map((p) => p.view), ...this.#gates.map((g) => g.far), this.#rock, ...this.#gates.map((g) => g.near));
    this.#view.addChild(this.#sky, this.#world);
    app.stage.addChild(this.#view);
    this.resize();
  }
  /** Fits the flight to the screen. */
  resize(): void {
    const { width, height } = this.#app.screen, cover = Math.max(width / 390, height / 844);
    this.#sky.width = 390 * cover; this.#sky.height = 844 * cover; this.#sky.x = (width - this.#sky.width) / 2;
    this.#world.scale.set(width / 390);
    this.#world.position.set(width / 2, height * FLIGHT.middle);
  }
  /** The one beside ours. Its picture may come a moment later. */
  #other({ who, at }: NonNullable<Way['beside']>): Container {
    const view = new Container(), land = this.#still('home');
    land.texture = Texture.EMPTY;
    this.#art.later(`rival-${who}`).then((texture) => { if (!land.destroyed) { land.texture = texture; const { width, height } = sizeOf('home'); land.width = width; land.height = height; } }, () => undefined);
    view.addChild(land, this.#still('command'));
    view.position.set(at.x, at.y);
    return view;
  }
  #still(name: string): Sprite {
    const size = sizeOf(name), sprite = new Sprite(this.#art.still(name));
    sprite.anchor.set(size.x / size.width, size.y / size.height);
    sprite.width = size.width; sprite.height = size.height;
    if (name === 'command') { const p = inPicture(ground(cellOf(2, 2))); sprite.position.set(p.x, p.y); }
    return sprite;
  }

  /** Where the finger is, as a place across the screen from -1 to 1. */
  steer(across: number): void { this.#aim = Math.max(-130, Math.min(130, across * 195)); }

  /** Returns what has just happened, how many beacons are lit, and whether the flight is over. With every breath of the engines it tells how hard they burn, from 0 to 1. */
  update(dt: number): { age: number; lit: number; passed: boolean; missed: boolean; met: boolean; roar: number | null; done: boolean } {
    const before = this.#age, { gates, over, passer } = this.#way;
    this.#age += dt;
    const easing = Math.min(1, this.#age / 2) * Math.min(1, Math.max(0, over - this.#age) / 3), push = FLIGHT.idle + (1 - FLIGHT.idle) * easing;
    this.#x += (this.#aim - this.#x) * Math.min(1, dt * 1.7);
    const shake = motion.calm ? 0 : push;
    this.#rock.position.set(this.#x + Math.sin(this.#age * 31) * shake, Math.sin(this.#age * 1.3) * (motion.calm ? 0 : 5) + Math.cos(this.#age * 37) * shake);
    this.#rock.rotation = (this.#aim - this.#x) * 0.0011;
    this.#bells.burn([{ push }, { push }, { push }], dt);
    this.#joint?.update(dt);
    this.#streaks.alpha = this.#belt.alpha = Math.min(1, this.#age / COMES);
    this.#streaks.clear();
    for (let n = 0; n < 40; n += 1) {
      const y = ((n * 97 + this.#age * (260 + (n % 7) * 60) * push) % 1000) - 560, x = ((n * 61) % 400) - 200;
      this.#streaks.moveTo(x, y).lineTo(x, y - (16 + (n % 5) * 14) * push).stroke({ color: 0xfff0dc, width: 1.2, alpha: 0.14 + (n % 4) * 0.08 });
    }
    this.#drift.forEach(({ view, light, pace }, n) => {
      view.y += dt * SPEED * pace * push;
      view.rotation += dt * 0.15 * pace;
      if (view.y > 420) view.y -= 1100;
      if (light !== null) light.alpha = motion.calm ? 0.55 : 0.5 + 0.35 * Math.sin(this.#age * 2.2 + n * 1.7);
    });
    this.#goBy();
    let passed = false, missed = false;
    gates.forEach((gate, n) => {
      const hoop = this.#gates[n];
      if (hoop === undefined) return;
      const since = this.#age - gate.at, y = since * SPEED;
      if (since >= 0 && this.#passed === n) {
        this.#passed = n + 1;
        const off = gate.x - this.#x, through = Math.abs(off) < SPARE;
        if (through) { this.#lit += 1; passed = true; } else missed = true;
        this.#hit[n] = through ? 0 : Math.sign(off);
      }
      this.#drawHoop(hoop.far, n, since, -1);
      this.#drawHoop(hoop.near, n, since, 1);
      hoop.far.visible = hoop.near.visible = y > -640 && y < 460;
    });
    return { age: this.#age, lit: this.#lit, passed, missed, met: passer !== null && before < passer.at && this.#age >= passer.at, roar: before === 0 || Math.floor(before / BREATH) < Math.floor(this.#age / BREATH) ? push : null, done: this.#age >= over };
  }
  #lit = 0;
  /** Ships cross ahead of us in a wide curve, nose first, and leave on the far side. */
  #goBy(): void {
    const { passer } = this.#way;
    this.#trails.clear();
    this.#flames.begin();
    if (passer === null) { this.#flames.end(); return; }
    const { at, side } = passer, pose = (p: number): Pose => along({ x: side * -290, y: -70 }, { x: side * -120, y: -190 }, { x: side * 40, y: -300 }, { x: side * 310, y: -390 }, p);
    this.#passers.forEach((ship, n) => {
      const p = (this.#age - at - n * BEHIND) / PASSING;
      ship.view.visible = p > 0 && p < 1;
      if (!ship.view.visible) return;
      const { x, y, heading, thrust } = pose(p);
      ship.pose(x, y, heading);
      ship.burn(this.#flames, thrust, motion.calm ? 0 : Math.random() * 0.25);
      for (let k = 1; k <= TRAIL; k += 1) {
        const was = pose(p - k * 0.014), left = 1 - k / TRAIL;
        if (p > k * 0.014) this.#trails.circle(was.x, was.y, 0.8 + left * 2.2).fill({ color: 0xffd9a0, alpha: left * 0.45 });
      }
    });
    this.#flames.end();
  }
  /** What became of each hoop once the rock reached it: 0 is flown through, -1 and 1 are knocked away to that side. */
  readonly #hit: (number | undefined)[] = [];

  /** Draws the far half (-1) or the near half (1) of a hoop, `since` seconds after the rock reached it. */
  #drawHoop(half: Graphics, n: number, since: number, side: -1 | 1): void {
    const wide = this.#joint === null ? 1 : PAIR.hoop, across = HOOP.across * wide, deep = HOOP.deep * wide, { lamps } = HOOP, hit = this.#hit[n], knocked = hit === undefined ? 0 : hit * since, color = hit === undefined ? 0xffb347 : hit === 0 ? 0x7ff0b4 : 0x8a90a0;
    const flash = hit === 0 ? Math.max(0, 1 - since * 1.6) : 0, near = side === 1;
    const arc = (grow: number, stroke: { color: number; width: number; alpha: number }): void => {
      for (let k = 0; k <= 24; k += 1) {
        const turn = Math.PI * k / 24 * side, x = Math.cos(turn) * across * grow, y = Math.sin(turn) * deep * grow;
        if (k === 0) half.moveTo(x, y); else half.lineTo(x, y);
      }
      half.stroke({ ...stroke, cap: 'round', join: 'round' });
    };
    half.clear();
    half.position.set((this.#way.gates[n]?.x ?? 0) + knocked * 190, since * SPEED);
    half.rotation = knocked * 0.7;
    half.alpha = Math.max(0, 1 - Math.abs(knocked) * 0.6);
    // What is nearer is thicker and brighter.
    arc(1, { color, width: near ? 18 : 12, alpha: 0.16 + flash * 0.4 });
    arc(1, { color: 0x2a2f45, width: near ? 9 : 6, alpha: 1 });
    arc(1, { color, width: near ? 4 : 2.5, alpha: near ? 1 : 0.75 });
    if (flash > 0) arc(1 + (1 - flash) * 0.35, { color: 0xd8ffe9, width: 3, alpha: flash });
    for (let k = 0; k < lamps / 2; k += 1) {
      const turn = Math.PI * (k + 0.5) / (lamps / 2) * side, x = Math.cos(turn) * across, y = Math.sin(turn) * deep, size = near ? 5.5 : 3.5;
      // Before the rock comes, the lamps blink one after another. Lit, they all stay on.
      const on = hit === 0 || (hit === undefined && (Math.floor(this.#age * 6) + k) % 5 === 0);
      half.circle(x, y, size + 2.5).fill(0x1a1e30);
      if (on) half.circle(x, y, size * 2.6).fill({ color, alpha: 0.28 });
      half.circle(x, y, size).fill(on ? 0xfffbe8 : color);
    }
  }

  destroy(): void { this.#app.stage.removeChild(this.#view); this.#view.destroy({ children: true }); }
}
