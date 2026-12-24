/** Flying Anvil itself, engines burning, into somebody's rock. It reads the run and never changes it. */
import { Container, Graphics, Sprite, type Application } from 'pixi.js';
import { FLAT, TAU, ground, type Point } from '@game/board';
import { TICKS_PER_SECOND } from '@game/content';
import { lookOf } from '@game/hulls';
import { inPicture } from '@game/raid';
import { ABOVE, CRASH_TICKS, SIZES, WAY, canVeer, secondsLeft, seen, type Run, type Seen, type Threat } from '@game/ram';
import { colonyAt, type Building, type Colony, type GameState } from '@game/state';
import type { GameEvent } from '@game/systems';
import type { Art } from './art';
import { mouthOf } from './Bells';
import { BREAKS, Breaking } from './Breaking';
import { Effects } from './Effects';
import { Lights } from './Lights';
import { motion } from './motion';
import { RockPicture, isTribunal, landOf } from './Rock';
import type { Scene } from './scene';
import { warmUp } from './Shards';
import { Turned } from './Turned';

/** What the player holds over it: nothing. Where Anvil is steered is part of the run. */
export type BurnLook = null;

const WIDE = 390;
/** What must stay in sight above the middle of Anvil, and below it. A short screen shows less of the flames, but always their rock. */
const OVERHEAD = 385, BELOW = 240, LEAST = 0.74;
/** How high on the screen they touch, and how many seconds before that it is settled where. */
const TOUCH = -72, SETTLED = 0.6;
interface Flying { readonly view: Container; readonly turned: Turned; readonly flames: Lights; x: number; y: number }

/** Where they touch, in the picture of their rock, when Anvil is this far to one side. */
function touching(x: number): Point {
  const theirs = seen(x, 0, 0, ABOVE);
  return { x: (0.55 * (seen(x, x, 0).x - theirs.x)) / SIZES.theirs, y: (TOUCH - theirs.y) / SIZES.theirs };
}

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
  /** Smoke, sparks and splinters that stay behind as the rock flies on. */
  readonly #wake = new Container();
  #left: { readonly sprite: Sprite; readonly life: number; readonly vx: number; readonly vy: number; readonly grow: number; readonly most: number; age: number }[] = [];
  readonly #effects: Effects;
  readonly #flying = new Map<number, Flying>();
  #ours: RockPicture | null = null;
  #theirs: RockPicture | null = null;
  #breaking: Breaking | null = null;
  /** What stood on each rock when they met. What the crash takes away goes one after another, and not all at once. */
  readonly #stood = new Map<number, readonly Building[]>();
  readonly #holes = new Map<number, readonly number[]>();
  readonly #gone = new Set<number>();
  #tracers: { readonly from: { x: number; y: number }; readonly to: { x: number; y: number }; age: number }[] = [];
  /** Seen by nobody, and gone after half a second. */
  #faint: Container | null;
  #age = 0;
  /** How far it has flown, for what goes by. */
  #way = 0;
  #shake = 0;
  #middle = 0;
  #scale = 1;
  /** Where the last run was seen from, so that what happens between two pictures is drawn in its place. */
  #from = 0;

  constructor(app: Application, art: Art) {
    this.#app = app;
    this.#art = art;
    this.#sky = new Sprite(art.still('sky-war'));
    this.#effects = new Effects(art);
    this.#rounds.blendMode = this.#marks.blendMode = 'add';
    for (let n = 0; n < 14; n += 1) {
      const pebble = new Sprite(art.still('pebble-wild'));
      pebble.anchor.set(0.5);
      this.#drift.push(pebble);
    }
    this.#world.addChild(this.#streaks, this.#far, ...this.#drift, this.#wake, this.#near, this.#marks, this.#air, this.#rounds, this.#effects.view);
    app.stage.addChild(this.#sky, this.#world);
    warmUp(app.renderer, art.glow);
    this.#faint = this.#rehearse();
    this.resize(0, 0);
  }

  /** Lights too faint to see, behind a mask as the cracks are, so that what draws those is ready too. */
  #rehearse(): Container {
    const faint = new Container(), hole = new Graphics().rect(0, 0, 9, 9).fill(0xffffff);
    for (const blend of ['add', 'normal'] as const) {
      const light = new Sprite(this.#art.glow);
      light.width = light.height = 9;
      light.alpha = 0.02;
      light.blendMode = blend;
      light.mask = hole;
      faint.addChild(light);
    }
    faint.addChild(hole);
    this.#world.addChild(faint);
    return faint;
  }

  resize(top: number, bottom: number): void {
    const { width, height } = this.#app.screen, free = height - top - bottom;
    this.#scale = Math.min(width / WIDE, Math.max((LEAST * width) / WIDE, free / (OVERHEAD + BELOW)));
    this.#world.scale.set(this.#scale);
    this.#world.x = width / 2;
    this.#middle = top + Math.max((free * OVERHEAD) / (OVERHEAD + BELOW), OVERHEAD * this.#scale);
    this.#world.y = this.#middle;
    const cover = Math.max(width / WIDE, height / 844) * 1.08;
    this.#sky.width = WIDE * cover;
    this.#sky.height = 844 * cover;
    this.#sky.position.set((width - this.#sky.width) / 2, (height - this.#sky.height) / 2);
  }

  events(state: GameState, _rock: number, events: readonly GameEvent[]): void {
    const { run } = state.burn, x = run === null ? 0 : seen(run.x, run.x, 0).x;
    for (const event of events) {
      switch (event.type) {
        case 'ramShot': this.#tracers.push({ from: event.from, to: event.to, age: 0 }); this.#effects.flash(event.from.x, event.from.y, 44, 0xffc36a, 0.12); break;
        case 'ramDown': this.#effects.boom(event.at.x, event.at.y, event.what === 'ship' ? 34 : 18); this.#shake = Math.max(this.#shake, 0.3); break;
        case 'ramMissed': this.#effects.sparks(event.at.x, event.at.y + 20, 8, 60, 0xff8a60); break;
        case 'hit': case 'destroyed': case 'shielded': {
          if (run?.phase !== 'flying') break;
          const p = inPicture(ground(event.cell), 14);
          if (event.rock !== 0) { const at = seen(run.x, p.x * SIZES.theirs, run.far, ABOVE - p.y * SIZES.theirs); this.#effects.boom(at.x, at.y, 6 + 18 * at.size); break; }
          const at = { x: x + p.x * SIZES.ours, y: p.y * SIZES.ours };
          if (event.type === 'shielded') this.#effects.shell(at.x, at.y + 12); else this.#effects.boom(at.x, at.y, event.type === 'hit' ? 20 : 30);
          if (event.type === 'destroyed') for (let n = 0; n < 7; n += 1) this.#leave(at, 'pebble-wild', 6 + Math.random() * 10, 1.6, 0.2, 70);
          this.#shake = Math.max(this.#shake, event.type === 'shielded' ? 0.3 : 0.9);
          break;
        }
        case 'engineBroke': {
          const at = { x: x + mouthOf(event.cell).x * SIZES.ours, y: (mouthOf(event.cell).y - 20) * SIZES.ours };
          this.#effects.boom(at.x, at.y, 40);
          this.#effects.sparks(at.x, at.y, 26, 90, 0xffb060);
          for (let n = 0; n < 12; n += 1) this.#leave(at, n % 2 === 0 ? 'pebble-wild' : 'smoke', n % 2 === 0 ? 8 + Math.random() * 10 : 40, 2, n % 2 === 0 ? 0.1 : 1.6, 90);
          this.#shake = 1.3;
          break;
        }
        case 'collided': this.#shake = 1; break;
        default: break;
      }
    }
  }

  /** Lets something go, to fall behind as Anvil flies on. */
  #leave(at: Point, name: string, size: number, life: number, grow: number, wide: number, tint = 0xffffff): void {
    const sprite = new Sprite(this.#art.still(name));
    sprite.anchor.set(0.5);
    sprite.position.set(at.x, at.y);
    sprite.rotation = Math.random() * TAU;
    sprite.width = sprite.height = size;
    sprite.tint = tint;
    this.#wake.addChild(sprite);
    this.#left.push({ sprite, life, vx: (Math.random() - 0.5) * wide, vy: 95 + Math.random() * 80, grow, most: name === 'smoke' ? 0.55 : 1, age: 0 });
  }
  #trail(dt: number): void {
    for (const left of this.#left) {
      left.age += dt;
      const { sprite, life, vx, vy, grow, most, age } = left, p = age / life;
      if (p >= 1) { sprite.destroy(); continue; }
      sprite.position.set(sprite.x + vx * dt, sprite.y + vy * dt);
      sprite.scale.set(sprite.scale.x * (1 + grow * dt));
      sprite.rotation += dt * vx * 0.02;
      sprite.alpha = most * Math.min(1, p * 8) * (1 - p);
    }
    this.#left = this.#left.filter(({ age, life }) => age < life);
  }

  draw(state: GameState, _rock: number, _look: BurnLook, part: number, dt: number): void {
    const { run, heat } = state.burn, [anvil] = state.rocks;
    if (run === null) return;
    if (this.#age > 0.5) { this.#faint?.destroy({ children: true }); this.#faint = null; }
    // The crash goes by slowly until the dust is up, as the ones that matter do.
    const target = colonyAt(state, run.target), crash = run.phase === 'crash', since = (run.since + (crash && run.since >= CRASH_TICKS ? 0 : part)) / TICKS_PER_SECOND, flow = crash && since < 4 ? dt * 0.5 : dt;
    this.#age += flow;
    this.#from = run.x;
    const engines = anvil.buildings.filter((b) => b.kind === 'engine' && b.on).length, pace = run.speed / 32;
    this.#way += flow * (crash ? 0.03 : pace);
    this.#pass(crash ? 0.05 : pace);
    if (!crash) for (const rock of [anvil, target]) if (rock !== undefined) { this.#stood.set(rock.rock, rock.buildings); this.#holes.set(rock.rock, rock.site.craters); }
    this.#ours ??= this.#raise(anvil, 'home', this.#near);
    if (target !== undefined) this.#theirs ??= this.#meet(state, target);
    const push = engines === 0 || crash ? 0 : run.overburn ? 1.6 : 1, x = seen(run.x, run.x, 0).x, smoking = this.#ours.update(crash ? this.#falling(anvil, since, { x, y: 0 }, SIZES.ours) : anvil, dt, push, heat), shiver = motion.calm ? 0 : push * 0.8;
    // Thrown back when they touch, and again when it breaks.
    const back = crash ? 30 * Math.min(1, since * 3) * Math.exp(-since * 0.5) + (since > BREAKS ? 34 * Math.exp(-(since - BREAKS) * 1.1) * Math.min(1, (since - BREAKS) * 6) + 62 * (1 - Math.exp(-(since - BREAKS) * 0.6)) : 0) : 0;
    this.#ours.view.position.set(x + Math.sin(this.#age * 31) * shiver, Math.sin(this.#age * 1.3) * 3 + (motion.calm ? 0 : back));
    this.#ours.view.rotation = crash ? 0 : (run.aim - run.x) * 0.0007;
    for (const p of smoking) if (Math.random() < flow * (crash ? 2 : 7)) this.#leave({ x: x + p.x * SIZES.ours, y: p.y * SIZES.ours }, 'smoke', 20, 1.9, 1.1, 24, 0xb0a8a8);
    if (push > 0 && Math.random() < dt * 16 * push) this.#leave({ x: x + (Math.random() - 0.5) * 170 * SIZES.ours, y: 300 * SIZES.ours }, 'smoke', 26, 1.5, 1.2, 30, 0x9a7a6a);
    this.#rounds.clear();
    this.#marks.clear();
    if (target !== undefined && this.#theirs !== null) { this.#loom(run, target, this.#theirs, part, since, dt); if (crash) this.#crash(run, this.#theirs, since, flow); else if (run.phase === 'flying' && !canVeer(run)) this.#brace(run, this.#theirs); }
    this.#threats(run, target, part, flow);
    this.#trace(dt);
    this.#trail(flow);
    this.#effects.update(flow);
    this.#shake = Math.max(0, this.#shake - dt * 2.4);
    const jolt = motion.calm ? 0 : this.#shake + (crash ? 0 : push * 0.12), kick = !crash || motion.calm ? 0 : 26 * Math.exp(-since * 5) * Math.cos(since * 14) + (since > BREAKS ? 46 * Math.exp(-(since - BREAKS) * 3.2) * Math.cos((since - BREAKS) * 13) : 0);
    // Steps back from the crash, until both rocks are in the picture.
    const away = crash ? 1 - 0.3 * Math.min(1, Math.max(0, since - BREAKS) / 3.2) ** 0.7 : 1;
    this.#world.scale.set(this.#scale * away);
    this.#world.position.set(this.#app.screen.width / 2 + Math.sin(this.#age * 71) * jolt * 5, this.#middle + (1 - away) * -40 * this.#scale + Math.sin(this.#age * 60) * jolt * 6 + kick);
  }
  /** Brings their rock into the picture, and the sky that it has. */
  #meet(state: GameState, target: Colony): RockPicture {
    if (isTribunal(state, target.rock)) this.#art.later('sky-tribunal').then((texture) => { if (!this.#sky.destroyed) this.#sky.texture = texture; }, () => undefined);
    return this.#raise(target, landOf(state, target), this.#far);
  }
  #raise(colony: Colony, look: string, layer: Container): RockPicture {
    const rock = new RockPicture(this.#art, colony, look);
    if (colony.rock === 0) rock.view.scale.set(SIZES.ours);
    layer.addChild(rock.view);
    return rock;
  }

  /** What goes by on the way: lines of light, and loose rock on either side. */
  #pass(pace: number): void {
    this.#streaks.clear();
    for (let n = 0; n < 46; n += 1) {
      const z = 900 - ((n * 137 + this.#way * 210) % 1000), side = (n * 2.399) % TAU, wide = 150 + ((n * 61) % 200);
      const a = seen(this.#from, Math.cos(side) * wide * 2, z, Math.sin(side) * wide * 1.7), b = seen(this.#from, Math.cos(side) * wide * 2, z + 26 * pace + 6, Math.sin(side) * wide * 1.7);
      this.#streaks.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ color: 0xffeedd, width: 0.6 + 1.5 * a.size, alpha: Math.min(0.7, a.size * 0.75) });
    }
    this.#drift.forEach((pebble, n) => {
      const z = 1100 - ((n * 211 + this.#way * 120) % 1220), side = n % 2 === 0 ? -1 : 1, at = seen(this.#from, side * (250 + ((n * 53) % 160)), z, -90 + ((n * 97) % 260));
      pebble.position.set(at.x, at.y);
      pebble.width = pebble.height = (22 + ((n * 37) % 50)) * at.size;
      pebble.rotation = n + this.#age * 0.2;
      pebble.alpha = Math.min(1, (1100 - z) / 200);
    });
  }

  /** Their rock, growing from a dot to a wall. */
  #loom(run: Run, target: Colony, rock: RockPicture, part: number, since: number, dt: number): void {
    const veer = run.phase === 'veered' ? since * since * 60 : 0, far = run.phase === 'crash' ? 0 : Math.max(0, run.far - (run.speed / TICKS_PER_SECOND) * part);
    const at = seen(run.x, veer * 2.4, far, ABOVE);
    this.#far.position.set(at.x, at.y);
    this.#far.scale.set(at.size * SIZES.theirs);
    const crash = run.phase === 'crash';
    for (const p of rock.update(crash ? this.#falling(target, since, at, at.size * SIZES.theirs) : target, dt)) if (!crash && Math.random() < dt * 3) this.#effects.puff(at.x + p.x * SIZES.theirs * at.size, at.y + p.y * SIZES.theirs * at.size, 30 * at.size, 1);
  }
  /** A rock during the crash, with whatever has not gone yet. */
  #falling(colony: Colony, since: number, at: Point, size: number): Colony {
    const left = new Set(colony.buildings.map(({ id }) => id)), lost = (this.#stood.get(colony.rock) ?? []).filter(({ id }) => !left.has(id)), still = lost.filter((_, n) => since < BREAKS + 0.05 + (n / lost.length) * 1.9);
    for (const b of lost) {
      if (still.includes(b) || this.#gone.has(b.id)) continue;
      this.#gone.add(b.id);
      const p = inPicture(ground(b.cell), 14);
      this.#effects.boom(at.x + p.x * size, at.y + p.y * size, b.kind === 'command' ? 46 : 26 * size + 6);
    }
    // Before the blow has gone through it, its new craters are not there yet.
    return { ...colony, buildings: [...colony.buildings, ...still], site: since < BREAKS ? { ...colony.site, craters: this.#holes.get(colony.rock) ?? colony.site.craters } : colony.site };
  }
  /** Once nothing can stop it any more, the pictures of the crash are made ahead, one a frame. */
  #brace(run: Run, rock: RockPicture): void {
    if (!rock.laid) return;
    const breaking = this.#breaking ??= new Breaking(this.#art, this.#app.renderer, rock), left = secondsLeft(run), most = WAY.slide * left;
    if (left < SETTLED) breaking.aim(touching(run.x + Math.max(-most, Math.min(most, (run.aim - run.x) * (1 - Math.exp(-WAY.turn * left))))));
    breaking.prepare();
  }
  #crash(run: Run, rock: RockPicture, since: number, flow: number): void {
    // A game opened in the middle of a crash has to wait for the pictures.
    if (!rock.laid) return;
    const breaking = this.#breaking ??= new Breaking(this.#art, this.#app.renderer, rock), blow = breaking.aim(touching(run.x));
    if (!breaking.met) {
      breaking.meet(run.kept?.breaks === true);
      this.#far.addChild(breaking.skin);
      this.#world.addChild(breaking.front);
    }
    breaking.draw(since, flow, { x: this.#far.x + blow.x * SIZES.theirs, y: TOUCH }, this.#effects);
  }

  #threats(run: Run, target: Colony | undefined, part: number, dt: number): void {
    const alive = new Set(run.threats.map((t) => t.id));
    for (const [id, { view, turned }] of this.#flying) if (!alive.has(id)) { view.destroy({ children: true }); turned.shadow.destroy(); this.#flying.delete(id); }
    for (const thing of run.threats) {
      const at = seen(run.x, thing.x + (thing.drift * part) / TICKS_PER_SECOND, thing.z, thing.up);
      if (thing.age <= 2) this.#effects.flash(at.x, at.y, 34 * Math.max(0.35, at.size * 1.6), 0xff4050, 0.16);
      if (thing.kind === 'round') this.#round(run, thing, at); else this.#pose(thing, target, at, dt);
      if (thing.kind !== 'ship' && thing.z < 420) this.#mark(seen(run.x, thing.kind === 'round' ? thing.to : thing.x, 0).x, 1 - thing.z / 420, thing.kind === 'round' ? 36 : 54);
    }
  }
  /** Where it will come down, so that nobody is hit without having seen it coming. */
  #mark(x: number, near: number, wide: number): void {
    const size = wide * (1.7 - 0.7 * near);
    this.#marks.ellipse(x, 6, size, size * FLAT).stroke({ color: 0xff4a3a, width: 1.5 + 2 * near, alpha: 0.15 + 0.75 * near });
    this.#marks.ellipse(x, 6, wide, wide * FLAT).fill({ color: 0xff2a20, alpha: 0.16 * near });
  }
  /** The short tracer of our own turrets, in their colour. */
  #round(run: Run, thing: Threat, at: Seen): void {
    const left = Math.max(1, thing.z), long = Math.min(60, left * 0.16 + 16), back = seen(run.x, thing.x - ((thing.to - thing.x) * long) / left, thing.z + long, thing.up - ((6 - thing.up) * long) / left);
    this.#rounds.moveTo(back.x, back.y).lineTo(at.x, at.y).stroke({ color: 0xff3a50, width: 2.5 + 6 * at.size, alpha: 0.4, cap: 'round' });
    this.#rounds.moveTo(back.x, back.y).lineTo(at.x, at.y).stroke({ color: 0xffe0d6, width: 1 + 1.8 * at.size, cap: 'round' });
  }
  #pose(thing: Threat, target: Colony | undefined, at: Seen, dt: number): void {
    let flying = this.#flying.get(thing.id);
    if (flying === undefined) {
      const look = thing.kind === 'missile' ? 'breaker' : lookOf({ hull: 'raider', side: target?.owner ?? 'kryll' });
      flying = { view: new Container(), turned: new Turned(this.#art, look, thing.kind === 'missile' ? 1 : 1.05), flames: new Lights(this.#art.glow), x: at.x, y: at.y - 1 };
      flying.view.addChild(flying.flames.view, flying.turned.view);
      this.#air.addChild(flying.view);
      this.#flying.set(thing.id, flying);
    }
    const { view, turned, flames } = flying, dx = at.x - flying.x, dy = at.y - flying.y;
    // Ships lean into their weaving, but their guns stay on us.
    const heading = thing.kind === 'ship' ? Math.PI / 2 - thing.drift * 0.007 : Math.atan2(dy / FLAT + 0.001, dx);
    turned.pose(0, 0, heading);
    flames.begin();
    turned.burn(flames, 1, motion.calm ? 0 : Math.random() * 0.25);
    flames.end();
    view.position.set(at.x, at.y);
    view.scale.set(Math.max(0.16, thing.kind === 'ship' ? at.size * 1.6 : at.size * 1.5));
    flying.x += dx * 0.5;
    flying.y += dy * 0.5;
    if (thing.kind !== 'missile') return;
    this.#rounds.moveTo(at.x - Math.cos(heading) * 30 * at.size, at.y - Math.sin(heading) * 24 * at.size).lineTo(at.x - Math.cos(heading) * 74 * at.size, at.y - Math.sin(heading) * 58 * at.size).stroke({ color: 0xff9a40, width: 9 * at.size, alpha: 0.7, cap: 'round' });
    if (Math.random() < dt * 40) this.#effects.puff(at.x - Math.cos(heading) * 60 * at.size, at.y - Math.sin(heading) * 47 * at.size, 46 * at.size + 5, 1.2);
  }
  #trace(dt: number): void {
    for (const tracer of this.#tracers) {
      const p = tracer.age / 0.18, tail = Math.max(0, p - 0.45), at = (q: number): [number, number] => [tracer.from.x + (tracer.to.x - tracer.from.x) * q, tracer.from.y + (tracer.to.y - tracer.from.y) * q];
      this.#rounds.moveTo(...at(tail)).lineTo(...at(Math.min(1, p + 0.1))).stroke({ color: 0xffa64a, width: 8, alpha: 0.45, cap: 'round' });
      this.#rounds.moveTo(...at(tail)).lineTo(...at(Math.min(1, p + 0.1))).stroke({ color: 0xfff3d6, width: 2.6, cap: 'round' });
      tracer.age += dt;
    }
    this.#tracers = this.#tracers.filter(({ age }) => age < 0.18);
  }

  destroy(): void {
    this.#breaking?.destroy();
    for (const view of [this.#sky, this.#world]) { this.#app.stage.removeChild(view); view.destroy({ children: true }); }
  }
}
