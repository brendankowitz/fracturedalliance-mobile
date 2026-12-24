/** Anvil under way, engines burning. In the opening the player steers it through three beacons. Between contracts it cruises until it is told to land. */
import { Application, Container, Graphics, Sprite } from 'pixi.js';
import { cellOf, ground } from '@game/board';
import { inPicture } from '@game/raid';
import type { ConditionId } from '@game/rules';
import { sizeOf, type Art } from './art';
import { motion } from './motion';
import { skyOf } from './pictures';

const GATES = [{ at: 7, x: -84 }, { at: 12.5, x: 92 }, { at: 18, x: 0 }] as const;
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
  readonly #gates: Graphics[];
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
    this.#gates = (this.#opening ? GATES : []).map(() => new Graphics());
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
    this.#rock.scale.set(0.62);
    this.#world.addChild(this.#streaks, ...this.#drift.map((d) => d.sprite), ...this.#gates, this.#rock);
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
      const ring = this.#gates[n];
      if (ring === undefined) return;
      const y = (this.#age - gate.at) * SPEED, crossed = this.#age >= gate.at;
      if (crossed && this.#passed === n) {
        this.#passed = n + 1;
        const through = Math.abs(gate.x - this.#x) < 62;
        if (through) { this.#lit += 1; passed = true; } else missed = true;
        this.#hit[n] = through;
      }
      const color = !crossed ? 0xffb347 : this.#hit[n] === true ? 0x7ff0b4 : 0x8a90a0, beat = 1 + 0.04 * Math.sin(this.#age * 6);
      ring.clear().ellipse(gate.x, y - 40, 92 * beat, 40 * beat).stroke({ color, width: 5, alpha: 0.95 }).ellipse(gate.x, y - 40, 104 * beat, 46 * beat).stroke({ color, width: 1.5, alpha: 0.5 });
      ring.visible = y > -620 && y < 420;
    });
    return { lit: this.#lit, passed, missed, done: this.#age >= this.#end };
  }
  #lit = 0;
  readonly #hit: (boolean | undefined)[] = [];

  destroy(): void { this.#app.stage.removeChild(this.#view); this.#view.destroy({ children: true }); }
}
