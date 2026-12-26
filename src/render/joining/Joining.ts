/** The trial's picture of the last minute before two rocks are one place. The thumb steers ours, the other one has a will of its own. */
import { Container, Graphics, Sprite, type Application } from 'pixi.js';
import { FLAT, ground, row, SIZE, type Point } from '@game/board';
import type { Kind } from '@game/content';
import { inPicture } from '@game/raid';
import type { Colony } from '@game/state';
import { place, type Art, type Turning } from '../art';
import { Effects } from '../Effects';
import { Lights } from '../Lights';
import { motion } from '../motion';
import { along } from '../paths';
import { RockPicture } from '../Rock';
import { Turned } from '../Turned';
import { Joint } from './Joint';
import { advance, BRIDGE, isStraight, offOf, offsetOf, PRESS, restOf, SLOW, wayOf, type Approach } from './model';

/** What is to be heard. */
export type Noise = 'roar' | 'siren' | 'grind' | 'touch' | 'fall' | 'bridge' | 'done' | 'boat';

const ease = (p: number, from = 0, to = 1): number => { const q = Math.max(0, Math.min(1, (p - from) / (to - from))); return q * q * (3 - 2 * q); };
const chance = (n: number): number => { const far = Math.sin(n * 127.1 + 311.7) * 43758.5453; return far - Math.floor(far); };
/** Evening on both rocks, so that every lamp counts. */
const EVENING = { asked: 0xa9a3c9, pushed: 0x9c93b4 } as const;
const WINDOWS: Partial<Readonly<Record<Kind, number>>> = { command: 22, habitat: 26, life: 16, refinery: 18, vault: 12, water: 16 };
const AMBER = 0xffb45a, GREEN = 0x6dffb0;
/** The marks along both edges that are to meet: how far along the edge, from its back corner. */
const MARKS = [0.16, 0.5, 0.84] as const;
const ourMark = (p: number): Point => ({ x: 58 + p * 140, y: -100 + p * 100 });
const theirMark = (p: number): Point => ({ x: -188 + p * 140, y: 12 + p * 94 });
/** What the panels of the rock view leave of the screen, and how much of the rock it fits in there. */
const ROOM = { top: 146, bottom: 325, high: 364 } as const;
/** How long a building takes to go down, and when each of those that go does. */
const SINKING = 3.2;

/** Where the small jets are on Anvil. The wide ones look forward, and slow it down. */
const JETS = {
  left: [{ x: -190, y: 28, wide: false }], right: [{ x: 194, y: 34, wide: false }],
  front: [{ x: -122, y: -54, wide: true }, { x: 126, y: -58, wide: true }],
} as const;

interface Boat { readonly ship: Turned; readonly from: Point; readonly out: Point; readonly at: number; age: number }
interface Sinking { readonly sprite: Sprite; readonly from: Point; readonly theirs: boolean; readonly lean: number; age: number }

export class Joining {
  readonly approach: Approach;
  readonly #app: Application;
  readonly #art: Art;
  readonly #sky: Sprite;
  /** The sky over the rock view, which this one turns into at the end. */
  readonly #dawn: Sprite;
  readonly #shade = new Graphics();
  readonly #dust = new Graphics();
  readonly #world = new Container();
  readonly #near = new Container();
  readonly #far = new Container();
  readonly #ours: RockPicture;
  readonly #theirs: RockPicture;
  readonly #colonies: { readonly ours: Colony; readonly theirs: Colony };
  readonly #nozzles = new Graphics();
  /** Under our rock, on the ground, and over everything. */
  readonly #below: Lights;
  readonly #lamps: Lights;
  readonly #above: Lights;
  readonly #guides = new Graphics();
  readonly #effects: Effects;
  readonly #ferries: readonly Turned[];
  readonly #boats: Boat[] = [];
  readonly #sinking: Sinking[] = [];
  readonly #lost: { readonly id: number; readonly theirs: boolean; readonly at: number }[] = [];
  #joint: Joint | null = null;
  #noises: Noise[] = [];
  #room = { top: 0, bottom: 0 };
  /** How much the panel below covers, as far as the view has followed it. */
  #low = -1;
  #going = false;
  #home = 0;
  #age = 0;
  #passed = 0;
  /** How hot the seam still is. */
  #cooling = 0;
  #push = 1;
  #hold = 0;
  #shove = 0;
  #due = { roar: 0, siren: 0.5, grind: 0, spark: 0 };
  /** Each street of theirs, from the edge that meets ours inwards: how bright it is. */
  readonly #streets = Array.from({ length: SIZE }, () => 0);

  constructor(app: Application, art: Art, approach: Approach, colonies: { readonly ours: Colony; readonly theirs: Colony }) {
    this.#app = app;
    this.#art = art;
    this.approach = approach;
    this.#colonies = colonies;
    this.#sky = new Sprite(art.still(approach.mood === 'asked' ? 'sky-home' : 'sky-war'));
    this.#dawn = new Sprite(art.still('sky-home'));
    this.#dawn.alpha = 0;
    this.#ours = new RockPicture(art, colonies.ours, 'home');
    this.#theirs = new RockPicture(art, colonies.theirs, 'rival-grund');
    this.#ours.view.tint = this.#theirs.view.tint = EVENING[approach.mood];
    this.#below = new Lights(art.glow);
    this.#lamps = new Lights(art.glow);
    this.#above = new Lights(art.glow);
    this.#effects = new Effects(art);
    // Dust of stone, and not steam.
    this.#effects.view.tint = 0xead2bd;
    this.#ferries = approach.mood === 'asked' ? (['scout', 'odo', 'scout'] as const).map((name) => new Turned(art, name, name === 'odo' ? 0.62 : 0.8)) : [];
    // Small jets that the two sides and the front of the rock have for steering and for slowing down.
    for (const { x, y, wide } of [...JETS.left, ...JETS.right, ...JETS.front]) this.#nozzles.roundRect(x - (wide ? 9 : 5), y - (wide ? 5 : 8), wide ? 18 : 10, wide ? 10 : 16, 4).fill(0x3c424d).stroke({ color: 0xd8703a, width: 2 });
    this.#far.addChild(this.#theirs.view);
    this.#near.addChild(this.#ours.view, this.#nozzles);
    this.#world.addChild(this.#far, this.#below.view, this.#near, this.#lamps.view, this.#guides, ...this.#ferries.map(({ view }) => view), this.#effects.view, this.#above.view);
    app.stage.addChild(this.#sky, this.#dawn, this.#shade, this.#dust, this.#world);
    if (approach.mood === 'pushed') this.#man();
  }

  /** Everybody who lives there has a place in a boat, and all of them are away long before we are there. */
  #man(): void {
    const ships: readonly Turning[] = ['scout', 'grund', 'scout', 'scout', 'grund', 'scout', 'scout', 'grund', 'scout'];
    ships.forEach((name, n) => {
      const street = SIZE - 1 - Math.floor((n / ships.length) * SIZE), left = n % 2 === 0, cell = { i: 1 + (n * 2) % 4, j: street }, p = { x: (cell.i - cell.j) * 32, y: (cell.i + cell.j - SIZE + 1) * 20 };
      const ship = new Turned(this.#art, name, name === 'grund' ? 0.56 : 0.82);
      ship.view.alpha = 0;
      this.#world.addChildAt(ship.view, this.#world.getChildIndex(this.#effects.view));
      this.#boats.push({ ship, from: p, out: { x: left ? -470 : 420, y: -330 - chance(n) * 190 }, at: 0.05 + n * 0.066, age: 0 });
    });
  }

  /** Keeps both rocks between the panels: ours low at first, and the pair in the middle at the end. */
  resize(top: number, bottom: number): void {
    this.#room = { top, bottom };
    if (this.approach.phase === 'closing') this.#low = bottom;
    const { width, height } = this.#app.screen, cover = Math.max(width / 390, height / 844);
    for (const sky of [this.#sky, this.#dawn]) { sky.width = 390 * cover; sky.height = 844 * cover; sky.x = (width - sky.width) / 2; }
    this.#shade.clear().rect(0, 0, width, height).fill({ color: 0x05060d, alpha: 0.3 });
    this.#frame();
  }
  #frame(): void {
    const { width, height } = this.#app.screen, { top } = this.#room, bottom = this.#low, free = Math.max(200, height - top - bottom), { gap } = this.approach;
    const scale = Math.min(width / 640, free / (590 + 0.5 * gap)), over = Math.max(0, free - (590 + gap) * scale);
    // At first we are seen to go sideways. The nearer they are, the more the view keeps the pair in the middle.
    const { x } = offsetOf(this.approach), ours = -118 + this.approach.x, middle = (ours + x / 2) * ease(gap, 330, 0);
    // In the end it goes down to our own rock, to where the rock view will have it a moment later.
    const p = ease(this.#home), room = height - ROOM.top - ROOM.bottom, near = Math.min(width / 390, Math.max(0.6, room / ROOM.high)), low = ROOM.top + Math.min(Math.max(room / 2, 246 * near), room - 118 * near);
    const mix = (from: number, to: number): number => from + (to - from) * p, now = mix(scale, near), centre = mix(middle, ours);
    this.#world.scale.set(now);
    this.#world.position.set(width / 2 - centre * now, mix(height - bottom - over / 2 - 262 * scale, low));
  }
  /** Goes over to the rock view: down to our own ground, while the day comes. Nothing else is to be done here after that. */
  goHome(): void { this.#going = true; }
  /** Whether it is there. */
  get isHome(): boolean { return this.#home >= 1; }
  #dayBreaks(dt: number): void {
    if (!this.#going) return;
    this.#home = motion.calm ? 1 : Math.min(1, this.#home + dt / 1.5);
    const p = ease(this.#home), from = EVENING[this.approach.mood], part = (shift: number): number => { const c = (from >> shift) & 255; return Math.round(c + (255 - c) * p) << shift; }, tint = part(16) + part(8) + part(0);
    this.#ours.view.tint = this.#theirs.view.tint = tint;
    if (this.#joint !== null) this.#joint.view.tint = tint;
    this.#dawn.alpha = p;
    this.#shade.alpha = this.#lamps.view.alpha = this.#dust.alpha = 1 - p;
    this.#nozzles.alpha = 1 - p;
    for (const { view } of this.#ferries) view.alpha *= 1 - p;
  }

  /** Where the middle of each rock is, in the picture. */
  #middles(): { readonly ours: Point; readonly theirs: Point } {
    const at = offsetOf(this.approach), ours = { x: -118 + this.approach.x, y: 0 };
    // They breathe a very little, each in its own time, as everything does out here. Once they touch, they are one stone.
    const free = motion.calm ? 0 : ease(this.approach.gap, 0, 120);
    return { ours: { x: ours.x, y: Math.sin(this.#age * 0.5) * 2 * free }, theirs: { x: ours.x + at.x, y: at.y + Math.sin(this.#age * 0.41 + 2) * 2.4 * free } };
  }

  /** Returns what has just begun to be heard. */
  update(dt: number): Noise[] {
    const a = this.approach, before = a.phase;
    this.#noises = [];
    this.#age += dt;
    advance(a, dt);
    if (before === 'closing' && a.phase === 'pressing') {
      this.#joint = new Joint(this.#art, a.mood, restOf(a));
      this.#joint.view.tint = EVENING[a.mood];
      this.#near.addChild(this.#joint.view);
      this.#touch();
    }
    if (before === 'pressing' && a.phase === 'bridging') this.#noises.push('bridge');
    this.#cooling = a.phase === 'pressing' ? a.since / PRESS[a.mood] : a.phase === 'closing' ? 0 : this.#cooling * Math.exp(-dt / 9);
    if (before === 'bridging' && a.phase === 'resting') this.#noises.push('done');
    this.#low += (this.#room.bottom - this.#low) * (1 - Math.exp(-dt * 3));
    this.#frame();
    const { ours, theirs } = this.#middles();
    this.#near.position.set(ours.x, ours.y);
    this.#far.position.set(theirs.x, theirs.y);
    this.#below.begin();
    this.#lamps.begin();
    this.#above.begin();
    this.#burn(ours, theirs, dt);
    this.#light(ours, theirs, dt);
    this.#guide(ours, theirs);
    if (a.mood === 'asked') this.#ferry(ours, theirs); else { this.#leave(theirs, dt); this.#alarm(theirs, dt); }
    if (a.phase === 'pressing') this.#press(ours, dt);
    if (a.phase !== 'closing') this.#give(ours, theirs);
    this.#sink(dt);
    this.#dayBreaks(dt);
    this.#joint?.update(dt, a.phase === 'pressing' ? 0 : a.phase === 'bridging' ? ease(a.since / BRIDGE, 0.05, 0.92) : 1, a.phase === 'pressing' ? a.since / PRESS[a.mood] : 1, a.mood === 'pushed' ? this.#cooling : 0);
    this.#below.end();
    this.#lamps.end();
    this.#above.end();
    this.#effects.update(dt);
    this.#fly(dt);
    return this.#noises;
  }

  /** Dust that we pass on the way, slower as we do. */
  #fly(dt: number): void {
    this.#passed += dt * (this.approach.phase === 'closing' ? this.approach.speed : 0);
    const { width, height } = this.#app.screen;
    this.#dust.clear();
    for (let n = 0; n < 34; n += 1) {
      const near = 0.3 + chance(n) * 0.9, y = ((chance(n + 60) + this.#passed * 0.0021 * near) % 1.06) * height;
      this.#dust.circle(chance(n + 20) * width, y, 0.7 + near * 0.9).fill({ color: 0xcfe0ff, alpha: 0.22 + near * 0.3 });
    }
  }

  #burn(ours: Point, theirs: Point, dt: number): void {
    const a = this.approach, closing = a.phase === 'closing', slide = 1 - Math.exp(-dt * 2.4), flicker = motion.calm ? 0 : 0.1 * Math.sin(this.#age * 31);
    // The three bells push. Held back they go down to a pilot light, and the jets in front push the other way.
    this.#push += ((closing ? (a.held ? 0 : 1) : a.mood === 'pushed' && a.phase === 'pressing' ? 0.75 : 0) - this.#push) * slide;
    this.#hold += ((closing && a.held ? 1 : 0) - this.#hold) * slide;
    this.#shove += (Math.max(-1, Math.min(1, a.shove / 26)) - this.#shove) * (1 - Math.exp(-dt * 6));
    for (const p of this.#ours.update(this.#colonies.ours, dt, this.#push < 0.03 ? 0 : this.#push)) if (Math.random() < dt * 2) this.#effects.puff(ours.x + p.x, ours.y + p.y, 34, 1.6);
    this.#theirs.update(this.#colonies.theirs, dt);
    const jet = (p: Point, dx: number, dy: number, power: number, tint: number): void => {
      if (power < 0.04) return;
      const long = 62 * power * (1 + flicker);
      this.#above.beam(p, { x: p.x + dx * long, y: p.y + dy * long }, 22, tint, 0.85 * Math.min(1, power * 2));
      this.#above.beam(p, { x: p.x + dx * long * 0.5, y: p.y + dy * long * 0.5 }, 10, 0xffffff, 0.9 * Math.min(1, power * 2));
    };
    // What pushes us to the right blows to the left.
    for (const { x, y } of JETS.left) jet({ x: ours.x + x - 5, y: ours.y + y }, -1, 0, this.#shove, 0x59b4ff);
    for (const { x, y } of JETS.right) jet({ x: ours.x + x + 5, y: ours.y + y }, 1, 0, -this.#shove, 0x59b4ff);
    for (const { x, y } of JETS.front) jet({ x: ours.x + x, y: ours.y + y - 4 }, 0, -1, 0.95 * this.#hold, 0x59b4ff);
    const theirsPush = closing ? Math.max(-1, Math.min(1, a.theirDrift / 5)) : 0;
    jet({ x: theirs.x - 196, y: theirs.y + 22 }, -1, 0, Math.max(0, theirsPush) * 0.8, 0x5cffc8);
    jet({ x: theirs.x + 190, y: theirs.y + 22 }, 1, 0, Math.max(0, -theirsPush) * 0.8, 0x5cffc8);
    this.#due.roar -= dt;
    if (this.#push + this.#hold > 0.35 && this.#due.roar <= 0) { this.#due.roar = 1; this.#noises.push('roar'); }
  }

  /** The lamps along the streets, and the windows. */
  #light(ours: Point, theirs: Point, dt: number): void {
    const a = this.approach, way = a.phase === 'closing' ? wayOf(a) : 1;
    for (let n = 0; n < SIZE; n += 1) {
      // Asked, they put a lamp out for us, one street after another. Pushed, each street goes dark when its people have gone.
      const on = a.mood === 'asked' ? way > 0.04 + n * 0.12 : way < 0.12 + n * 0.115, flick = !on && (this.#streets[n] ?? 0) > 0.05 && !motion.calm && a.mood === 'pushed' ? 0.72 + 0.28 * Math.sin(this.#age * 19 + n) : 1;
      this.#streets[n] = (this.#streets[n] ?? 0) + (Number(on) - (this.#streets[n] ?? 0)) * (this.#age < 0.1 ? 1 : 1 - Math.exp(-dt * 1.5));
      this.#street(theirs, SIZE - 1 - n, (this.#streets[n] ?? 0) * flick, a.mood === 'asked' ? 0xffc06a : 0xffa65a);
      this.#street(ours, n, 1, AMBER);
    }
    const lit = (at: Point, colony: Colony, bright: (street: number) => number): void => {
      for (const { cell, kind, on } of colony.buildings) {
        const high = WINDOWS[kind], p = inPicture(ground(cell)), power = bright(row(cell));
        if (high === undefined || !on || power < 0.03) continue;
        this.#lamps.spot(at.x + p.x, at.y + p.y - high, 62, 0xffb45a, 0.5 * power);
        this.#lamps.spot(at.x + p.x, at.y + p.y - high, 20, 0xffe6b0, 0.6 * power);
      }
    };
    lit(ours, this.#colonies.ours, () => 1);
    lit(theirs, this.#colonies.theirs, (street) => this.#streets[SIZE - 1 - street] ?? 0);
  }
  #street(at: Point, j: number, power: number, tint: number): void {
    if (power < 0.03) return;
    for (let i = 0; i < SIZE; i += 1) {
      const x = at.x + (i - j + 0.5) * 32, y = at.y + (i + j + 0.5 - SIZE + 1) * 20 - 4;
      this.#lamps.spot(x, y, 26, tint, 0.45 * power);
      this.#lamps.spot(x, y, 6, 0xfff0cc, 0.95 * power);
    }
  }

  /** Three lamps on our edge, three on theirs, and a dotted line down from each of theirs to where it will land. */
  #guide(ours: Point, theirs: Point): void {
    const a = this.approach, clear = this.#guides.clear(), shown = a.phase === 'closing' ? 1 - ease(this.approach.gap, 24, 0) : 0, tint = isStraight(a) ? GREEN : AMBER, off = offOf(a);
    if (shown <= 0) return;
    for (const p of MARKS) {
      const lamp = ourMark(p), high = theirMark(p), from = { x: theirs.x + high.x, y: theirs.y + high.y }, to = { x: ours.x + lamp.x + off, y: ours.y + lamp.y + off * FLAT };
      this.#above.spot(ours.x + lamp.x, ours.y + lamp.y, 40, tint, 0.8 * shown);
      this.#above.spot(ours.x + lamp.x, ours.y + lamp.y, 11, 0xffffff, shown);
      clear.ellipse(ours.x + lamp.x, ours.y + lamp.y, 15, 9.4).stroke({ color: tint, width: 2.6, alpha: 0.95 * shown });
      this.#above.spot(from.x, from.y, 30, tint, 0.75 * shown);
      const long = to.y - from.y, dots = Math.floor(long / 17);
      for (let n = 0; n < dots; n += 1) {
        const q = (n + (motion.calm ? 0.5 : (this.#age * 0.8) % 1)) / dots;
        clear.circle(from.x + (to.x - from.x) * q, from.y + long * q, 2.6).fill({ color: tint, alpha: 0.85 * shown * Math.min(1, q * 6, (1 - q) * 8) });
      }
      clear.ellipse(to.x, to.y, 8, 5).fill({ color: tint, alpha: 0.9 * shown });
    }
  }

  /** Boats that go round and round between the two, over one rock and then over the other, always bow first. */
  #ferry(ours: Point, theirs: Point): void {
    const a = this.approach, dx = theirs.x - ours.x, dy = (theirs.y - ours.y) / FLAT, long = Math.sqrt(dx * dx + dy * dy), ux = dx / long, uy = dy / long, reach = long / 2 + 18;
    const at = (turn: number, wide: number): Point => {
      const c = Math.cos(turn) * reach, s = Math.sin(turn) * wide;
      return { x: (ours.x + theirs.x) / 2 + c * ux - s * uy, y: (ours.y + theirs.y) / 2 - 34 + (c * uy + s * ux) * FLAT };
    };
    this.#ferries.forEach((ship, n) => {
      const pace = 0.3 - n * 0.045, turn = this.#age * pace + 2.6 + n * 2.1, wide = 62 + n * 26, p = at(turn, wide), q = at(turn + 0.02, wide), there = ease(this.#age, 1 + n * 5, 3 + n * 5);
      ship.view.alpha = there;
      ship.pose(p.x, p.y, Math.atan2((q.y - p.y) / FLAT, q.x - p.x));
      ship.burn(this.#above, 0.75 * there, motion.calm ? 0 : 0.12 * Math.sin(this.#age * 27 + n));
      const bow = ship.spot(0.5, 0, 0.1);
      this.#above.spot(bow.x, bow.y, 20, 0xfff0c0, 0.7 * there);
    });
    if (Math.floor(this.#age / 11) !== Math.floor((this.#age - 1 / 60) / 11) && a.phase === 'closing') this.#noises.push('boat');
  }

  /** Theirs go one after the other, up and away to both sides. None comes back. */
  #leave(theirs: Point, dt: number): void {
    const way = this.approach.phase === 'closing' ? wayOf(this.approach) : 1;
    for (const boat of this.#boats) {
      const { ship, from, out } = boat;
      if (way < boat.at) { ship.view.visible = false; continue; }
      if (boat.age === 0) this.#noises.push('boat');
      boat.age += dt;
      const p = boat.age / 9, q = p ** 1.7, side = Math.sign(out.x), pose = along({ x: theirs.x + from.x, y: theirs.y + from.y - 24 }, { x: theirs.x + from.x + side * 60, y: theirs.y + from.y - 60 }, { x: side * 230, y: theirs.y - 60 }, { x: out.x, y: theirs.y + out.y * 0.4 }, q);
      ship.view.visible = p < 1;
      if (p >= 1) continue;
      ship.view.alpha = ease(p, 0, 0.08);
      ship.pose(pose.x, pose.y, pose.heading);
      ship.burn(this.#above, 0.5 + 0.5 * Math.min(1, p * 2), motion.calm ? 0 : 0.12 * Math.sin(this.#age * 29));
      if (Math.sin(this.#age * 5 + from.x) > 0.2) this.#above.spot(ship.view.x, ship.view.y - 12, 26, 0xff5a48, 0.8);
    }
  }

  /** Two red lights that go round, on their command and at their edge, until there is no power left to turn them. */
  #alarm(theirs: Point, dt: number): void {
    const a = this.approach, way = a.phase === 'closing' ? wayOf(a) : 1, power = a.phase === 'closing' ? 1 - 0.35 * ease(way, 0.75, 1) : a.phase === 'pressing' ? 0.65 * (1 - ease(a.since, 5, 9)) : 0;
    if (power <= 0.02) return;
    for (const [n, p] of [{ x: 0, y: -62 }, { x: -146, y: -26 }, { x: 146, y: -26 }].entries()) {
      const turn = motion.calm ? 0.6 : this.#age * 1.7 + n * 2.1, x = theirs.x + p.x, y = theirs.y + p.y;
      for (const side of [0, Math.PI]) {
        const long = n === 0 ? 150 : 90, to = { x: x + Math.cos(turn + side) * long, y: y + 14 + Math.sin(turn + side) * long * FLAT };
        this.#above.beam({ x, y }, to, 36, 0xff2a1c, 0.5 * power);
      }
      this.#above.spot(x, y, 58, 0xff3a28, 0.75 * power);
      this.#above.spot(x, y, 10, 0xffe0d0, power);
    }
    this.#due.siren -= dt;
    if (this.#due.siren <= 0) { this.#due.siren = 4.2; this.#noises.push('siren'); }
  }

  /** Where along the line that they meet, from the back to the front. */
  #seam(ours: Point, p: number): Point { return { x: ours.x + 74 + p * 128, y: ours.y - 98 + p * 104 }; }

  #touch(): void {
    const { landed, mood } = this.approach, { ours } = this.#middles();
    if (landed === null) return;
    this.#noises.push('touch');
    const hard = Math.min(1, landed.speed / (2 * SLOW));
    for (let n = 0; n < 9; n += 1) { const p = this.#seam(ours, n / 8); this.#effects.puff(p.x, p.y, 60 + hard * 70, 2.6 + chance(n), 26, (n % 2 === 0 ? -1 : 1) * 24); if (landed.speed > SLOW) this.#effects.sparks(p.x, p.y, 7, 70, 0xffc46a); }
    this.#effects.debris(ours.x + 140, ours.y - 40, Math.round(4 + hard * 10), 60 + hard * 50);
    // What stands nearest to the edge goes first. Nothing that a rock cannot do without is taken.
    const nearest = (colony: Colony, far: (cell: number) => number, count: number, isTheirs: boolean): void => {
      [...colony.buildings].filter(({ kind }) => kind !== 'command').sort((one, two) => far(one.cell) - far(two.cell)).slice(0, count)
        .forEach(({ id }, n) => { this.#lost.push({ id, theirs: isTheirs, at: 0.4 + n * (mood === 'pushed' ? 1.7 : 0.55) + (isTheirs ? 0 : 0.8) }); });
    };
    nearest(this.#colonies.ours, (cell) => row(cell), landed.ours, false);
    nearest(this.#colonies.theirs, (cell) => SIZE - 1 - row(cell), landed.theirs, true);
  }

  /** Stone on stone. Nothing shakes: it is slow, it throws dust and sparks, and it does not stop. */
  #press(ours: Point, dt: number): void {
    const a = this.approach, p = a.since / PRESS[a.mood], hard = a.mood === 'pushed' ? Math.min(1, (1 - p) * 4) : Math.max(0, 0.35 - p * 0.35);
    this.#due.spark -= dt;
    if (this.#due.spark <= 0 && hard > 0) {
      this.#due.spark = a.mood === 'pushed' ? 0.09 : 0.3;
      const at = this.#seam(ours, Math.random());
      if (a.mood === 'pushed') { this.#effects.sparks(at.x, at.y, 4, 52, 0xffb050); if (Math.random() < 0.35) this.#effects.ember(at.x, at.y, 64, 0xff6a20, 0.9); }
      if (Math.random() < 0.6) this.#effects.puff(at.x, at.y + 6, 54 + Math.random() * 50, 2.8, 30, (Math.random() - 0.5) * 60);
      if (a.mood === 'pushed' && Math.random() < 0.3) this.#effects.debris(at.x, at.y, 2, 44);
    }
    // The line glows where it grinds, a bright place wandering along it.
    if (a.mood === 'pushed') for (let n = 0; n < 9; n += 1) {
      const at = this.#seam(ours, (n + 0.5) / 9), wave = 0.45 + 0.4 * Math.sin(this.#age * 1.3 - n * 0.9);
      this.#above.spot(at.x, at.y, 46, 0xff5a1c, wave * hard * 0.5);
      this.#above.spot(at.x, at.y, 13, 0xffd890, wave * hard * 0.7);
    }
    this.#due.grind -= dt;
    if (this.#due.grind <= 0 && a.mood === 'pushed' && p < 0.85) { this.#due.grind = 1.3; this.#noises.push('grind'); }
  }

  /** Whatever could not stand it goes, one after the other. */
  #give(ours: Point, theirs: Point): void {
    for (let n = this.#lost.length - 1; n >= 0; n -= 1) {
      const lost = this.#lost[n];
      if (lost === undefined || (this.approach.phase === 'pressing' && lost.at > this.approach.since)) continue;
      this.#lost.splice(n, 1);
      this.#fall(lost.id, lost.theirs, lost.theirs ? theirs : ours);
    }
  }

  /** It gives way slowly, into its own dust. Nobody was in it. */
  #fall(id: number, theirs: boolean, at: Point): void {
    const colony = theirs ? this.#colonies.theirs : this.#colonies.ours, n = colony.buildings.findIndex((b) => b.id === id), b = colony.buildings[n];
    if (b === undefined) return;
    colony.buildings.splice(n, 1);
    const p = inPicture(ground(b.cell)), sprite = new Sprite();
    this.#art.later(b.kind).then((texture) => { if (!sprite.destroyed) { sprite.texture = texture; place(sprite, b.kind); } }, () => undefined);
    sprite.position.set(p.x, p.y);
    sprite.tint = 0x8d8494;
    (theirs ? this.#far : this.#near).addChild(sprite);
    this.#sinking.push({ sprite, from: p, theirs, lean: chance(id) < 0.5 ? -1 : 1, age: 0 });
    this.#effects.puff(at.x + p.x, at.y + p.y, 80, 3, 24);
    this.#noises.push('fall');
  }
  #sink(dt: number): void {
    for (let n = this.#sinking.length - 1; n >= 0; n -= 1) {
      const falling = this.#sinking[n];
      if (falling === undefined) continue;
      const { sprite, from, theirs, lean } = falling, middle = theirs ? this.#far : this.#near;
      falling.age += dt;
      const p = falling.age / SINKING, q = p * p;
      sprite.position.set(from.x + lean * 5 * q, from.y + 10 * q);
      sprite.rotation = lean * 0.2 * q;
      sprite.scale.y = Math.abs(sprite.scale.x) * (1 - 0.62 * q);
      sprite.alpha = 1 - ease(p, 0.72, 1);
      if (Math.random() < dt * 9) this.#effects.puff(middle.x + from.x + (Math.random() - 0.5) * 46, middle.y + from.y + 6, 46 + Math.random() * 34, 2.4, 20);
      if (p >= 1) { sprite.destroy(); this.#sinking.splice(n, 1); }
    }
  }

  destroy(): void {
    for (const view of [this.#sky, this.#dawn, this.#shade, this.#dust, this.#world]) { this.#app.stage.removeChild(view); view.destroy({ children: true }); }
  }
}
