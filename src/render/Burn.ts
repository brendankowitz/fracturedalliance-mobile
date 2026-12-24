/** Flying Anvil itself, engines burning, into somebody's rock. It reads the run and never changes it. */
import { Container, Graphics, Sprite, type Application, type Texture } from 'pixi.js';
import { FLAT, TAU, ground } from '@game/board';
import { TICKS_PER_SECOND } from '@game/content';
import { inPicture } from '@game/raid';
import { ABOVE, SIZES, WAY, seen, type Run, type Threat } from '@game/ram';
import { colonyAt, type Colony, type GameState } from '@game/state';
import type { GameEvent } from '@game/systems';
import type { Art } from './art';
import { RAIDERS, Turned } from './Board';
import { Effects } from './Effects';
import { RockPicture } from './Rock';
import type { Scene } from './scene';

/** What the player holds over it: nothing. Where Anvil is steered is part of the run. */
export type BurnLook = null;

const WIDE = 390;
/** What must stay in sight above the middle of Anvil, and below it. */
const OVERHEAD = 430, BELOW = 170;
/** The pieces their rock breaks into, as shares of its picture, and which way each one goes. */
const PLATES: readonly (readonly (readonly [number, number])[])[] = [
  [[0, 0], [0.38, 0], [0.42, 0.3], [0.2, 0.36], [0, 0.42]],
  [[0.38, 0], [1, 0], [1, 0.3], [0.68, 0.36], [0.42, 0.3]],
  [[0, 0.42], [0.2, 0.36], [0.42, 0.3], [0.46, 0.52], [0.28, 0.66], [0, 0.7]],
  [[0.42, 0.3], [0.68, 0.36], [0.66, 0.6], [0.46, 0.52]],
  [[0.68, 0.36], [1, 0.3], [1, 0.72], [0.74, 0.7], [0.66, 0.6]],
  [[0, 0.7], [0.28, 0.66], [0.46, 0.52], [0.5, 0.78], [0.46, 1], [0, 1]],
  [[0.46, 0.52], [0.66, 0.6], [0.74, 0.7], [1, 0.72], [1, 1], [0.46, 1], [0.5, 0.78]],
];
interface Plate { readonly view: Container; readonly out: { readonly x: number; readonly y: number }; readonly spin: number }
interface Chip { readonly sprite: Sprite; readonly angle: number; readonly pace: number; readonly size: number; readonly spin: number }
interface Flying { readonly turned: Turned; x: number; y: number }

export class Burn implements Scene<BurnLook> {
  readonly #app: Application;
  readonly #art: Art;
  readonly #sky: Sprite;
  readonly #world = new Container();
  readonly #streaks = new Graphics();
  readonly #drift: Sprite[] = [];
  readonly #far = new Container();
  readonly #near = new Container();
  readonly #marks = new Graphics();
  readonly #air = new Container();
  readonly #rounds = new Graphics();
  readonly #burst = new Container();
  readonly #light: Sprite;
  readonly #effects: Effects;
  readonly #flying = new Map<number, Flying>();
  readonly #still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  #ours: RockPicture | null = null;
  #theirs: RockPicture | null = null;
  #plates: Plate[] = [];
  #chips: Chip[] = [];
  #tracers: { readonly from: { x: number; y: number }; readonly to: { x: number; y: number }; age: number }[] = [];
  /** Where Anvil was last seen being steered, from -1 to 1. */
  aim = 0;
  #age = 0;
  #gone = 0;
  #shake = 0;
  #middle = 0;
  #scale = 1;
  #booms = 0;

  constructor(app: Application, art: Art) {
    this.#app = app;
    this.#art = art;
    this.#sky = new Sprite(art.still('sky-war'));
    this.#effects = new Effects(art);
    this.#light = new Sprite(art.glow);
    this.#light.anchor.set(0.5);
    this.#light.blendMode = this.#rounds.blendMode = this.#marks.blendMode = 'add';
    this.#light.visible = false;
    for (let n = 0; n < 14; n += 1) {
      const pebble = new Sprite(art.still('pebble-wild'));
      pebble.anchor.set(0.5);
      this.#drift.push(pebble);
    }
    this.#world.addChild(this.#streaks, this.#far, ...this.#drift, this.#near, this.#marks, this.#air, this.#rounds, this.#burst, this.#effects.view, this.#light);
    app.stage.addChild(this.#sky, this.#world);
    this.resize(0, 0);
  }

  resize(top: number, bottom: number): void {
    const { width, height } = this.#app.screen, free = height - top - bottom;
    this.#scale = Math.min(width / WIDE, Math.max(0.55, free / (OVERHEAD + BELOW)));
    this.#world.scale.set(this.#scale);
    this.#world.x = width / 2;
    this.#middle = top + (free * OVERHEAD) / (OVERHEAD + BELOW);
    this.#world.y = this.#middle;
    const cover = Math.max(width / WIDE, height / 844) * 1.08;
    this.#sky.width = WIDE * cover;
    this.#sky.height = 844 * cover;
    this.#sky.position.set((width - this.#sky.width) / 2, (height - this.#sky.height) / 2);
  }

  events(state: GameState, _rock: number, events: readonly GameEvent[]): void {
    const { run } = state.burn, x = run?.x ?? 0;
    for (const event of events) {
      switch (event.type) {
        case 'ramShot': this.#tracers.push({ from: event.from, to: event.to, age: 0 }); this.#effects.flash(event.from.x, event.from.y, 26, 0xffc36a, 0.1); break;
        case 'ramDown': this.#effects.boom(event.at.x, event.at.y, event.what === 'ship' ? 30 : 18); this.#shake = Math.max(this.#shake, 0.3); break;
        case 'ramMissed': this.#effects.sparks(event.at.x, event.at.y + 20, 5, 40, 0xff8a60); break;
        case 'hit': case 'destroyed': case 'shielded': {
          if (event.rock !== 0 || run?.phase === 'crash') break;
          const p = inPicture(ground(event.cell), 14), at = { x: x + p.x * SIZES.ours, y: p.y * SIZES.ours };
          if (event.type === 'shielded') this.#effects.shell(at.x, at.y + 12); else this.#effects.boom(at.x, at.y, event.type === 'hit' ? 17 : 26);
          this.#shake = Math.max(this.#shake, event.type === 'shielded' ? 0.3 : 0.9);
          break;
        }
        case 'engineBroke': {
          const p = inPicture(ground(event.cell));
          this.#effects.boom(x + p.x * SIZES.ours, (p.y + 60) * SIZES.ours, 34);
          this.#shake = 1.2;
          break;
        }
        case 'rammed': this.#break(); break;
        default: break;
      }
    }
  }

  /** Takes a picture of their rock as it stood, and cuts it into plates. */
  #break(): void {
    if (this.#theirs === null) return;
    const { view } = this.#theirs, at = view.getLocalBounds(), texture: Texture = this.#app.renderer.generateTexture({ target: view, resolution: 2 });
    for (const shape of PLATES) {
      const plate = new Container(), picture = new Sprite(texture), points = shape.map(([x, y]) => ({ x: at.x + x * at.width, y: at.y + y * at.height })), mask = new Graphics().poly(points).fill(0xffffff);
      const middle = { x: points.reduce((sum, p) => sum + p.x, 0) / points.length, y: points.reduce((sum, p) => sum + p.y, 0) / points.length };
      picture.position.set(at.x, at.y);
      picture.mask = mask;
      plate.pivot.set(middle.x, middle.y);
      plate.position.set(middle.x, middle.y);
      plate.addChild(picture, mask);
      const away = { x: middle.x, y: middle.y - 210 }, long = Math.max(60, Math.sqrt(away.x * away.x + away.y * away.y));
      this.#plates.push({ view: plate, out: { x: away.x / long + away.x / 400, y: away.y / long }, spin: middle.x / 420 });
      this.#far.addChild(plate);
    }
    view.visible = false;
    for (let n = 0; n < 46; n += 1) {
      const sprite = new Sprite(this.#art.still('pebble-wild'));
      sprite.anchor.set(0.5);
      sprite.tint = n % 3 === 0 ? 0xffc9a0 : 0xffffff;
      this.#burst.addChild(sprite);
      this.#chips.push({ sprite, angle: (n * 2.399) % TAU, pace: 0.4 + ((n * 37) % 60) / 60, size: 10 + ((n * 53) % 46), spin: ((n * 17) % 9) - 4 });
    }
  }

  draw(state: GameState, _rock: number, _look: BurnLook, part: number, dt: number): void {
    const { run, heat } = state.burn, [anvil] = state.rocks;
    if (run === null) return;
    this.aim = run.aim / WAY.side;
    const target = colonyAt(state, run.target);
    // The crash goes by slowly at first, as the ones that matter do.
    const since = (run.since + part) / TICKS_PER_SECOND, slow = run.phase === 'crash' && since < 2.6 ? 0.35 : 1, flow = dt * slow;
    this.#age += flow;
    const engines = anvil.buildings.filter((b) => b.kind === 'engine' && b.on).length, pace = run.speed / 32, crash = run.phase === 'crash';
    this.#gone += flow * (crash ? 0.05 : pace);
    this.#pass(crash ? 0.1 : pace);
    this.#ours ??= this.#raise(anvil, 'home', this.#near);
    if (target !== undefined && this.#theirs === null) this.#theirs = this.#raise(target, target.owner === 'us' ? 'home' : `rival-${target.owner}`, this.#far);
    const push = engines === 0 || crash ? 0 : run.overburn ? 1.7 : 1, x = run.x + (run.aim - run.x) * 0.02 * part, jolt = this.#still ? 0 : this.#shake + (crash ? 0 : push * 0.16);
    this.#ours.update(anvil, dt, push, heat);
    this.#ours.view.position.set(x + Math.sin(this.#age * 31) * push * 0.8, Math.sin(this.#age * 1.3) * 3 + this.#recoil(since, crash));
    this.#ours.view.rotation = crash ? -0.05 * Math.min(1, since) * Math.exp(-since * 0.4) : (run.aim - run.x) * 0.0013;
    if (target !== undefined && this.#theirs !== null) this.#loom(run, target, part, since, dt);
    this.#threats(run, target, part, flow);
    this.#trace(dt);
    for (const mouth of this.#ours.hot(heat, 0.45)) if (Math.random() < dt * 9) this.#effects.puff(x + mouth.x * SIZES.ours, mouth.y * SIZES.ours, 26, 1);
    if (crash) this.#crash(since, flow);
    this.#effects.update(flow);
    this.#shake = Math.max(0, this.#shake - dt * 2.4);
    this.#world.position.set(this.#app.screen.width / 2 + Math.sin(this.#age * 71) * jolt * 5, this.#middle + Math.sin(this.#age * 60) * jolt * 6);
  }
  #raise(colony: Colony, look: string, layer: Container): RockPicture {
    const rock = new RockPicture(this.#art, colony, look);
    rock.view.scale.set(SIZES.ours);
    layer.addChild(rock.view);
    return rock;
  }
  /** Anvil stops dead and is thrown back a little. */
  #recoil(since: number, crash: boolean): number { return crash ? 34 * Math.min(1, since * 1.2) * Math.exp(-since * 0.25) : 0; }

  /** What goes by on the way: lines of light, and loose rock on either side. */
  #pass(pace: number): void {
    this.#streaks.clear();
    for (let n = 0; n < 46; n += 1) {
      const z = 900 - ((n * 137 + this.#gone * 210) % 1000), side = (n * 2.399) % TAU, wide = 150 + ((n * 61) % 200);
      const a = seen(Math.cos(side) * wide * 1.6, z, Math.sin(side) * wide * 1.7), b = seen(Math.cos(side) * wide * 1.6, z + 26 * pace + 6, Math.sin(side) * wide * 1.7);
      this.#streaks.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ color: 0xffeedd, width: 0.6 + 1.5 * a.size, alpha: Math.min(0.7, a.size * 0.75) });
    }
    this.#drift.forEach((pebble, n) => {
      const z = 1100 - ((n * 211 + this.#gone * 120) % 1220), side = n % 2 === 0 ? -1 : 1, at = seen(side * (170 + ((n * 53) % 120)), z, -90 + ((n * 97) % 260));
      pebble.position.set(at.x, at.y);
      pebble.width = pebble.height = (22 + ((n * 37) % 50)) * at.size;
      pebble.rotation = n + this.#age * 0.2;
      pebble.alpha = Math.min(1, (1100 - z) / 200);
    });
  }

  /** Their rock, growing from a dot to a wall. */
  #loom(run: Run, target: Colony, part: number, since: number, dt: number): void {
    const rock = this.#theirs;
    if (rock === null) return;
    const veer = run.phase === 'veered' ? since * since * 60 : 0, far = run.phase === 'crash' ? 0 : Math.max(0, run.far - (run.speed / TICKS_PER_SECOND) * part);
    const at = seen(veer * 2.4, far, ABOVE);
    this.#far.position.set(at.x, at.y);
    this.#far.scale.set(at.size * SIZES.theirs);
    rock.view.position.set(0, 0);
    rock.view.scale.set(1);
    if (run.phase !== 'crash') rock.update(target, dt);
    this.#plates.forEach(({ view, out, spin }) => {
      const go = 1 - Math.exp(-since * 0.42);
      view.x = view.pivot.x + out.x * go * 330;
      view.y = view.pivot.y + out.y * go * 300 - since * 5;
      view.rotation = spin * go * 0.9;
      view.alpha = Math.max(0, Math.min(1, (7.2 - since) / 2.5));
    });
  }

  #threats(run: Run, target: Colony | undefined, part: number, dt: number): void {
    const alive = new Set(run.threats.map((t) => t.id));
    for (const [id, { turned }] of this.#flying) if (!alive.has(id)) { turned.view.destroy({ children: true }); turned.shadow.destroy(); this.#flying.delete(id); }
    this.#rounds.clear();
    this.#marks.clear();
    for (const thing of run.threats) {
      const at = seen(thing.x + (thing.drift * part) / TICKS_PER_SECOND, thing.z, thing.up);
      if (thing.age <= 2) this.#effects.flash(at.x, at.y, 34 * Math.max(0.35, at.size * 1.6), 0xff4050, 0.16);
      if (thing.kind === 'round') this.#round(thing, at); else this.#pose(thing, target, at, dt);
      if (thing.kind !== 'ship' && thing.z < 420) this.#mark(thing.kind === 'round' ? thing.to : thing.x, 1 - thing.z / 420, thing.kind === 'round' ? 34 : 50);
    }
  }
  /** Where it will come down, so that nobody is hit without having seen it coming. */
  #mark(x: number, near: number, wide: number): void {
    const size = wide * (1.7 - 0.7 * near);
    this.#marks.ellipse(x, 6, size, size * FLAT).stroke({ color: 0xff4a3a, width: 1.5 + 2 * near, alpha: 0.15 + 0.75 * near });
    this.#marks.ellipse(x, 6, wide, wide * FLAT).fill({ color: 0xff2a20, alpha: 0.16 * near });
  }
  #round(thing: Threat, at: ReturnType<typeof seen>): void {
    const left = Math.max(1, thing.z), long = Math.min(90, left * 0.3 + 30), back = seen(thing.x - ((thing.to - thing.x) * long) / left, thing.z + long, thing.up - ((6 - thing.up) * long) / left);
    this.#rounds.moveTo(back.x, back.y).lineTo(at.x, at.y).stroke({ color: 0xff2a40, width: 3 + 13 * at.size, alpha: 0.35, cap: 'round' });
    this.#rounds.moveTo(back.x, back.y).lineTo(at.x, at.y).stroke({ color: 0xffd8d0, width: 1 + 4 * at.size, cap: 'round' });
    this.#rounds.circle(at.x, at.y, 2 + 6 * at.size).fill({ color: 0xffffff, alpha: 0.9 });
  }
  #pose(thing: Threat, target: Colony | undefined, at: ReturnType<typeof seen>, dt: number): void {
    let flying = this.#flying.get(thing.id);
    if (flying === undefined) {
      flying = { turned: new Turned(this.#art, thing.kind === 'missile' ? 'breaker' : RAIDERS[target?.owner ?? 'kryll'], thing.kind === 'missile' ? 1 : 1.05), x: at.x, y: at.y - 1 };
      this.#air.addChild(flying.turned.view);
      this.#flying.set(thing.id, flying);
    }
    const { turned } = flying, dx = at.x - flying.x, dy = at.y - flying.y;
    // Ships lean into their weaving, but their guns stay on us.
    const heading = thing.kind === 'ship' ? Math.PI / 2 - thing.drift * 0.007 : Math.atan2(dy / FLAT + 0.001, dx);
    turned.pose(at.x, at.y, heading, 1);
    turned.view.scale.set(Math.max(0.16, thing.kind === 'ship' ? at.size * 1.35 : at.size * 1.15));
    flying.x += dx * 0.5;
    flying.y += dy * 0.5;
    if (thing.kind === 'missile' && Math.random() < dt * 34) this.#effects.puff(at.x - dx * 2, at.y - 26 * at.size, 30 * at.size + 5, 1.1);
  }
  #trace(dt: number): void {
    for (const tracer of this.#tracers) {
      const p = tracer.age / 0.13, tail = Math.max(0, p - 0.45), at = (q: number): [number, number] => [tracer.from.x + (tracer.to.x - tracer.from.x) * q, tracer.from.y + (tracer.to.y - tracer.from.y) * q];
      this.#rounds.moveTo(...at(tail)).lineTo(...at(Math.min(1, p + 0.1))).stroke({ color: 0xffa64a, width: 5, alpha: 0.4, cap: 'round' });
      this.#rounds.moveTo(...at(tail)).lineTo(...at(Math.min(1, p + 0.1))).stroke({ color: 0xfff3d6, width: 1.8, cap: 'round' });
      tracer.age += dt;
    }
    this.#tracers = this.#tracers.filter(({ age }) => age < 0.13);
  }

  /** Light, plates, a ring going out, fire, and then the dust. */
  #crash(since: number, flow: number): void {
    const at = { x: 0, y: -70 };
    this.#light.visible = since < 6;
    this.#light.position.set(at.x, at.y);
    const glare = this.#still ? 0.35 : 1;
    this.#light.width = this.#light.height = 500 + 1500 * Math.min(1, since * 3);
    this.#light.tint = since < 0.35 ? 0xffffff : 0xffb066;
    this.#light.alpha = glare * (since < 0.35 ? 1 : 0.75 * Math.exp(-(since - 0.35) * 0.7));
    for (const { sprite, angle, pace, size, spin } of this.#chips) {
      const go = (1 - Math.exp(-since * 0.5)) * 470 * pace, near = 1 + since * 0.28 * pace;
      sprite.position.set(at.x + Math.cos(angle) * go, at.y + Math.sin(angle) * go * 0.85);
      sprite.width = sprite.height = size * near;
      sprite.rotation = angle + since * spin * 0.35;
      sprite.alpha = Math.max(0, Math.min(1, (6.5 - since) / 2));
    }
    this.#booms -= flow;
    if (this.#booms <= 0 && since < 3.4) {
      this.#booms = 0.075;
      const wide = 60 + since * 45, angle = Math.random() * TAU;
      this.#effects.boom(at.x + Math.cos(angle) * wide * Math.random() * 2, at.y + Math.sin(angle) * wide * Math.random(), 26 + Math.random() * 34);
    }
    this.#marks.clear();
    const ring = 1 - Math.exp(-since * 0.9);
    this.#marks.ellipse(at.x, at.y, ring * 520, ring * 520 * FLAT * 0.7).stroke({ color: 0xffd9a8, width: 22 * (1 - ring) + 1, alpha: 0.8 * (1 - ring) });
    if (since < 1.4) this.#shake = this.#still ? 0 : 1.9 * (1 - since / 1.4);
  }

  destroy(): void {
    for (const view of [this.#sky, this.#world]) { this.#app.stage.removeChild(view); view.destroy({ children: true }); }
  }
}
