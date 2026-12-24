/** Anvil under way, engines burning. In the opening the player steers it through three beacons. Between contracts it cruises until it is told to land. */
import { Application, Container, Graphics, Sprite } from 'pixi.js';
import { cellOf, ground } from '@game/board';
import { inPicture } from '@game/raid';
import type { ConditionId } from '@game/rules';
import { sizeOf, type Art } from './art';
import { motion } from './motion';
import { skyOf } from './pictures';

const GATES = [{ at: 7, x: -56 }, { at: 12.5, x: 56 }, { at: 18, x: 0 }] as const;
/** A beacon is a hoop lying flat, seen from above. The rock is about 100 to each side at its widest, so it fits with a little to spare. */
const HOOP = { across: 140, deep: 44, lamps: 10 } as const, ROCK = 0.52, SPARE = 44;
/** The mouths of the engines modelled into the rock, as tools/models/rock.py prints them. */
const NOZZLES = [{ x: -119.8, y: 165.3, radius: 19 }, { x: 109.3, y: 159.1, radius: 19 }, { x: 0, y: 218.4, radius: 23.8 }] as const;
export const FLIGHT_SECONDS = 22;
/** How long the engines take to burn out before a landing. */
const LANDING = 1.8;
const SPEED = 150;

interface Drift { readonly sprite: Sprite; readonly pace: number }

export class Flight {
  readonly #app: Application;
  readonly #art: Art;
  readonly #view = new Container();
  readonly #sky: Sprite;
  readonly #world = new Container();
  readonly #streaks = new Graphics();
  readonly #rock = new Container();
  readonly #burners: { readonly flame: Sprite; readonly glow: Sprite; readonly radius: number }[] = [];
  readonly #drift: Drift[] = [];
  /** The far half of each hoop goes behind the rock and the near half in front, so the rock flies through it. */
  readonly #gates: { readonly far: Graphics; readonly near: Graphics }[];
  #passed = 0;
  #age = 0;
  /** When it is over. */
  #end: number;
  readonly #opening: boolean;
  #x = 0;
  #aim = 0;

  /** Without a sky it is the opening. */
  constructor(app: Application, art: Art, sky?: ConditionId | null) {
    this.#app = app;
    this.#art = art;
    this.#opening = sky === undefined;
    this.#end = this.#opening ? FLIGHT_SECONDS : Infinity;
    this.#sky = new Sprite(art.still(this.#opening ? 'sky-war' : 'sky-home'));
    if (sky !== undefined && sky !== null) art.later(skyOf(sky)).then((texture) => { if (!this.#sky.destroyed) this.#sky.texture = texture; }, () => undefined);
    for (let n = 0; n < 12; n += 1) {
      const sprite = new Sprite(art.still('pebble-wild')), side = n % 2 === 0 ? -1 : 1;
      sprite.anchor.set(0.5);
      sprite.width = sprite.height = 24 + (n * 37) % 58;
      sprite.position.set(side * (118 + (n * 53) % 92), -700 + (n * 211) % 1100);
      sprite.rotation = n;
      this.#drift.push({ sprite, pace: 0.7 + ((n * 31) % 10) / 12 });
    }
    this.#gates = (this.#opening ? GATES : []).map(() => ({ far: new Graphics(), near: new Graphics() }));
    this.#rock.addChild(this.#still('home'));
    for (const nozzle of NOZZLES) {
      const flame = new Sprite(art.flame[0]), glow = new Sprite(art.glow);
      flame.anchor.set(0.5, 0.04); glow.anchor.set(0.5);
      flame.blendMode = glow.blendMode = 'add';
      flame.position.set(nozzle.x, nozzle.y); glow.position.set(nozzle.x, nozzle.y + 6);
      glow.tint = 0xff7a2a;
      this.#rock.addChild(glow, flame);
      this.#burners.push({ flame, glow, radius: nozzle.radius });
    }
    this.#rock.addChild(this.#still('command'));
    this.#rock.scale.set(ROCK);
    this.#world.addChild(this.#streaks, ...this.#drift.map((d) => d.sprite), ...this.#gates.map((g) => g.far), this.#rock, ...this.#gates.map((g) => g.near));
    this.#view.addChild(this.#sky, this.#world);
    app.stage.addChild(this.#view);
    this.resize();
  }
  /** Fits the flight to the screen. */
  resize(): void {
    const { width, height } = this.#app.screen, cover = Math.max(width / 390, height / 844);
    this.#sky.width = 390 * cover; this.#sky.height = 844 * cover; this.#sky.x = (width - this.#sky.width) / 2;
    this.#world.scale.set(width / 390);
    this.#world.position.set(width / 2, height * (this.#opening ? 0.6 : 0.36));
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

  land(): void { this.#end = Math.min(this.#end, this.#age + LANDING); }

  /** Returns how many beacons are lit, and whether the flight is over. */
  update(dt: number): { lit: number; passed: boolean; done: boolean; missed: boolean } {
    this.#age += dt;
    const easing = Math.min(1, this.#age / 2) * Math.min(1, Math.max(0, this.#end - this.#age) / 3), push = 0.25 + 0.75 * easing;
    // Nobody steers between contracts, so it weaves a little by itself.
    if (!this.#opening && !motion.calm) this.#aim = 34 * Math.sin(this.#age * 0.45);
    this.#x += (this.#aim - this.#x) * Math.min(1, dt * 1.7);
    const shake = motion.calm ? 0 : push;
    this.#rock.position.set(this.#x + Math.sin(this.#age * 31) * shake, Math.sin(this.#age * 1.3) * (motion.calm ? 0 : 5) + Math.cos(this.#age * 37) * shake);
    this.#rock.rotation = (this.#aim - this.#x) * 0.0011;
    this.#burners.forEach(({ flame, glow, radius }, n) => {
      const beat = 0.92 + 0.08 * Math.sin(this.#age * 23 + n * 2);
      flame.texture = this.#art.flame[Math.floor(this.#age * 18 + n * 3) % 8] ?? flame.texture;
      flame.width = radius * 4.2; flame.height = radius * 10 * push * beat;
      glow.width = glow.height = radius * 9 * beat; glow.alpha = 0.5 * push;
    });
    this.#streaks.clear();
    for (let n = 0; n < 40; n += 1) {
      const y = ((n * 97 + this.#age * (260 + (n % 7) * 60) * push) % 1000) - 560, x = ((n * 61) % 400) - 200;
      this.#streaks.moveTo(x, y).lineTo(x, y - (16 + (n % 5) * 14) * push).stroke({ color: 0xfff0dc, width: 1.2, alpha: 0.14 + (n % 4) * 0.08 });
    }
    for (const { sprite, pace } of this.#drift) {
      sprite.y += dt * SPEED * pace * push;
      sprite.rotation += dt * 0.15 * pace;
      if (sprite.y > 420) sprite.y -= 1100;
    }
    let passed = false, missed = false;
    GATES.forEach((gate, n) => {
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
    return { lit: this.#lit, passed, missed, done: this.#age >= this.#end };
  }
  #lit = 0;
  /** What became of each hoop once the rock reached it: 0 is flown through, -1 and 1 are knocked away to that side. */
  readonly #hit: (number | undefined)[] = [];

  /** Draws the far half (-1) or the near half (1) of a hoop, `since` seconds after the rock reached it. */
  #drawHoop(half: Graphics, n: number, since: number, side: -1 | 1): void {
    const { across, deep, lamps } = HOOP, hit = this.#hit[n], knocked = hit === undefined ? 0 : hit * since, color = hit === undefined ? 0xffb347 : hit === 0 ? 0x7ff0b4 : 0x8a90a0;
    const flash = hit === 0 ? Math.max(0, 1 - since * 1.6) : 0, near = side === 1;
    const arc = (grow: number, stroke: { color: number; width: number; alpha: number }): void => {
      for (let k = 0; k <= 24; k += 1) {
        const turn = Math.PI * k / 24 * side, x = Math.cos(turn) * across * grow, y = Math.sin(turn) * deep * grow;
        if (k === 0) half.moveTo(x, y); else half.lineTo(x, y);
      }
      half.stroke({ ...stroke, cap: 'round', join: 'round' });
    };
    half.clear();
    half.position.set((GATES[n]?.x ?? 0) + knocked * 190, since * SPEED);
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
