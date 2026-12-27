/** The call that is held open: a cord of light through the harbour, from lamp to lamp. It reads the state and never changes it. */
import { Container, Graphics, Sprite, type Application } from 'pixi.js';
import type { Point } from '@game/board';
import { friendsOf } from '@game/harbour';
import { carried, DARK, FADES, isLit, isOut, laid, LAMPS, QUIET, reach, SAILS, TOP, WARNING, type LineState } from '@game/line';
import type { GameState } from '@game/state';
import type { GameEvent } from '@game/systems';
import type { Art } from '../art';
import { Effects } from '../Effects';
import { dim, DUSK } from '../gloom';
import { Lights } from '../Lights';
import { motion } from '../motion';
import { along } from '../paths';
import { RockPicture } from '../Rock';
import type { Scene } from '../scene';
import { Turned } from '../Turned';
import { BERTHS, FERRY, Harbour, LOCKS, OUTWARDS } from './Harbour';
import type { Noise } from './Meeting';

/** What the thumb is drawing: the lamps it has been over, the one it would reach, and where it is on the screen. */
export interface LineLook { readonly path: readonly number[]; readonly next: number | null; readonly at: Point }

/** Where our own rock lies from theirs, and how much room there has to be around the lamps, in pixels of the screen. */
const OURS: Point = { x: 250, y: 200 };
const ROOM = { side: 25, over: 30, under: 44 };
const GOLD = 0xffc35a, WHITE = 0xfff2d0, GREEN = 0x6dffb0, RED = 0xff5a4a, GREY = 0x8b93ab, ICE = 0x8fd0ff;
/** How often a lamp that is about to go out blinks in a second. Never more than three times. */
const BLINKS = 2.4;
/** Seconds between two waves of light that run up the cord, and how fast they are, in lamps a second. */
const WAVES = 1.5, FAST = 3.2;

const ease = (p: number, from = 0, to = 1): number => { const q = Math.max(0, Math.min(1, (p - from) / (to - from))); return q * q * (3 - 2 * q); };
const chance = (n: number): number => { const far = Math.sin(n * 127.1 + 311.7) * 43758.5453; return far - Math.floor(far); };
const spotOf = (n: number): Point => LAMPS[n] ?? { x: 0, y: 0 };
/** A place on the cord between two lamps. It hangs a little. */
const between = (a: Point, b: Point, p: number): Point => ({ x: a.x + (b.x - a.x) * p, y: a.y + (b.y - a.y) * p + 26 * p * (1 - p) });

export class Line implements Scene<LineLook | null> {
  readonly #app: Application;
  readonly #art: Art;
  readonly #sky: Sprite;
  readonly #shade = new Graphics();
  readonly #world = new Container();
  readonly #harbour: Harbour;
  readonly #marks = new Graphics();
  readonly #below: Lights;
  readonly #above: Lights;
  readonly #effects: Effects;
  readonly #ferries: readonly Turned[];
  readonly #where: { x: number; y: number; heading: number }[];
  readonly #ours: Turned;
  readonly #raiders: readonly Turned[];
  readonly #friends: Record<'kryll' | 'grund', Turned>;
  #rock: RockPicture | null = null;
  #room = { top: 0, bottom: 0 };
  #time = 0;
  #noises: Noise[] = [];
  /** Ships that have done what they came for, or were turned away, and how long ago. */
  #gone: { readonly from: Point; readonly met: 'kryll' | 'grund' | null; age: number } | null = null;

  constructor(app: Application, art: Art) {
    this.#app = app;
    this.#art = art;
    this.#sky = new Sprite(art.still('sky-war'));
    this.#harbour = new Harbour(art);
    this.#below = new Lights(art.glow);
    this.#above = new Lights(art.glow);
    this.#effects = new Effects(art);
    this.#ferries = BERTHS.map(() => new Turned(art, 'ferry', FERRY));
    this.#where = BERTHS.map(({ x, y }) => ({ x, y, heading: OUTWARDS }));
    this.#ours = new Turned(art, 'scout', 1.15);
    this.#raiders = [0, 1].map(() => new Turned(art, 'raider', 0.9));
    this.#friends = { kryll: new Turned(art, 'fighter', 0.8), grund: new Turned(art, 'grund', 0.62) };
    this.#world.addChild(this.#harbour.view, this.#below.view, this.#marks, ...this.#ferries.map(({ view }) => view), this.#ours.view, ...this.#raiders.map(({ view }) => view), this.#friends.kryll.view, this.#friends.grund.view, this.#effects.view, this.#above.view);
    app.stage.addChild(this.#sky, this.#shade, this.#world);
  }

  resize(top: number, bottom: number): void {
    this.#room = { top, bottom: bottom > 0 ? bottom : this.#room.bottom };
    const { width, height } = this.#app.screen, cover = Math.max(width / 390, height / 844);
    this.#sky.width = 390 * cover;
    this.#sky.height = 844 * cover;
    this.#sky.x = (width - this.#sky.width) / 2;
    this.#shade.clear().rect(0, 0, width, height).fill({ color: 0x05060d, alpha: 0.4 });
    // Every lamp there can be is on the screen from the first moment, so that nothing ever moves under a finger.
    const xs = LAMPS.map(({ x }) => x), ys = LAMPS.map(({ y }) => y), left = Math.min(...xs), right = Math.max(...xs), high = Math.min(...ys), low = Math.max(...ys);
    const free = height - this.#room.top - this.#room.bottom - ROOM.over - ROOM.under, scale = Math.min((width - 2 * ROOM.side) / (right - left), free / (low - high));
    this.#world.scale.set(scale);
    this.#world.position.set(width / 2 - ((left + right) / 2) * scale, this.#room.top + ROOM.over + free / 2 - ((low + high) / 2) * scale);
  }

  /** Where a lamp is on the screen. */
  place(n: number): Point { const { x, y } = spotOf(n), { scale, position } = this.#world; return { x: position.x + x * scale.x, y: position.y + y * scale.y }; }
  /** The nearest of these lamps to a finger, if it is within reach of it. */
  nearest(at: Point, of: readonly number[], within: number): number | null {
    let best: number | null = null, far = within;
    for (const n of of) { const p = this.place(n), off = Math.hypot(p.x - at.x, p.y - at.y); if (off <= far) { best = n; far = off; } }
    return best;
  }

  events(state: GameState, _rock: number, events: readonly GameEvent[]): void {
    for (const event of events) {
      if (event.type === 'lampOut' || event.type === 'ferryHit') {
        const p = spotOf(event.lamp);
        this.#effects.sparks(p.x, p.y, 9, 46, 0xffd08a);
        this.#effects.puff(p.x, p.y, 34, 1.3, 16);
        if (event.type === 'ferryHit') this.#effects.flash(p.x, p.y, 90, 0xffb060, 0.3);
        this.#noises.push(event.type === 'ferryHit' ? 'fall' : 'dark');
      }
      if (event.type === 'shipsMet') { this.#gone = { from: spotOf(event.lamp), met: friendsOf(state)[event.lamp % Math.max(1, friendsOf(state).length)] ?? null, age: 0 }; this.#noises.push('back'); }
      if (event.type === 'ferrySent') this.#noises.push('boat');
      if (event.type === 'deckHears' && !motion.calm) { const p = spotOf(event.deck * 3 + 3); this.#effects.ring(p.x, p.y, 150, GOLD, 0.9); }
    }
  }

  draw(state: GameState, _rock: number, look: LineLook | null, part: number, dt: number): void {
    const { harbour: { line, streets } } = state;
    this.#time += dt;
    this.#wake(state);
    if (line === null) return;
    const hears = reach(line), risen = line.quiet === null ? 0 : ease((line.quiet + part) / QUIET, 0.45, 0.95) * TOP;
    // Whoever hears us has their lamps on. The others have turned them down, as they were told to. At the end it is still for a moment, and then all of them come on, one deck after another.
    this.#harbour.update({ streets: streets.map((street, n) => (line.quiet !== null ? (risen > n + 0.4 ? 'open' : 'dark') : street === 'open' ? 'open' : hears > n ? 'lit' : 'dark')), open: line.quiet !== null && risen >= TOP - 0.1, ferries: 0, kitchen: true }, 1, dt);
    this.#below.begin();
    this.#above.begin();
    this.#marks.clear();
    this.#listen(streets.map((street, n) => (street === 'open' ? 1 : hears > n ? 0.55 : 0)));
    this.#cord(line);
    this.#lamps(line, look, risen);
    this.#threaten(line, part);
    if (look !== null) this.#drawn(line, look);
    this.#fly(line, dt);
    this.#leave(dt);
    const bob = motion.calm ? 0 : Math.sin(this.#time * 0.9) * 2, home = spotOf(0);
    this.#ours.pose(home.x, home.y + 14 + bob, -Math.PI / 2);
    this.#ours.burn(this.#above, 0.2, 0);
    this.#below.end();
    this.#above.end();
    this.#effects.update(dt);
  }
  #wake(state: GameState): void {
    if (this.#rock !== null) return;
    this.#rock = new RockPicture(this.#art, state.rocks[0], 'home');
    this.#rock.view.tint = dim(DUSK.ground, 0.75);
    this.#rock.view.position.set(OURS.x, OURS.y);
    this.#rock.update(state.rocks[0], 0, 0);
    this.#world.addChildAt(this.#rock.view, 1);
  }

  /** Everybody who has come out to listen, each with a lantern. */
  #listen(decks: readonly number[]): void {
    decks.forEach((much, deck) => {
      const at = LOCKS[deck];
      if (at === undefined) return;
      for (let n = 0; n < Math.round(much * 12); n += 1) {
        const along = chance(n + deck * 31) - 0.5, x = at.x + along * 120 + 10, y = at.y - along * 74 + 22 * chance(n + deck * 17 + 5) + (motion.calm ? 0 : Math.sin(this.#time * 0.8 + n * 2.1) * 0.7);
        this.#below.spot(x, y, 13, GOLD, 0.5);
        this.#below.spot(x, y, 4, WHITE, 0.9);
      }
    });
  }

  #stretch(a: Point, b: Point, tint: number, width: number, alpha: number): void {
    const middle = between(a, b, 0.5);
    this.#marks.moveTo(a.x, a.y).quadraticCurveTo(2 * middle.x - (a.x + b.x) / 2, 2 * middle.y - (a.y + b.y) / 2, b.x, b.y).stroke({ color: tint, width, alpha, cap: 'round' });
  }
  /** The call itself: a cord, and waves of light that run up it for as far as anybody hears it. */
  #cord(line: LineState): void {
    const live = carried(line), still = line.quiet !== null;
    line.cord.forEach((n, i) => {
      const before = line.cord[i - 1];
      if (before === undefined) return;
      const a = spotOf(before), b = spotOf(n), on = i < live.length;
      this.#stretch(a, b, 0x1a1208, 7, 0.55);
      this.#stretch(a, b, on ? GOLD : GREY, on ? 4 : 2.5, on ? 0.95 : 0.6);
      if (!on) return;
      this.#stretch(a, b, 0xffffff, 1.4, 0.8);
      const m = between(a, b, 0.5);
      this.#below.beam(a, b, 26, GOLD, 0.4);
      this.#below.spot(m.x, m.y, 40, GOLD, 0.25);
      if (motion.calm || still) return;
      const wave = (this.#time * FAST) % (WAVES * FAST), p = wave - ((i - 1) % (WAVES * FAST));
      if (p < 0 || p > 1) return;
      const at = between(a, b, p);
      this.#above.spot(at.x, at.y, 30, GOLD, 0.8);
      this.#above.spot(at.x, at.y, 10, 0xffffff, 1);
    });
    // What is above a cut still glows for a while, and can be taken up again.
    const left = line.fades / FADES;
    line.loose.forEach((n, i) => {
      const before = line.loose[i - 1];
      if (before === undefined) return;
      const a = spotOf(before), b = spotOf(n);
      for (let k = 0; k < 6; k += 1) { const p = between(a, b, (k + 0.25) / 6), q = between(a, b, (k + 0.75) / 6); this.#marks.moveTo(p.x, p.y).lineTo(q.x, q.y); }
      this.#marks.stroke({ color: GOLD, width: 3, alpha: 0.25 + 0.5 * left, cap: 'round' });
    });
  }

  #lamps(line: LineState, look: LineLook | null, risen: number): void {
    const live = carried(line), end = look?.path.at(-1) ?? live.at(-1) ?? 0, asks = line.quiet === null && (look !== null || live.length === line.cord.length) && (reach(line) < TOP || look !== null);
    LAMPS.forEach(({ x, y, to, deck }, n) => {
      if (n === 0 || !isOut(line, n)) return;
      const dark = line.dark[n] ?? 0, on = live.includes(n) || risen > deck + 0.4, loose = line.loose.includes(n), post = this.#marks;
      post.moveTo(x, y + 3).lineTo(x, y + 17).stroke({ color: 0x1b1d2a, width: 5 }).ellipse(x, y + 18, 7, 3.5).fill(0x1b1d2a);
      if (dark > 0) {
        // Out: an empty ring with a stroke through it, which fills again until somebody lights it.
        post.circle(x, y, 11).fill({ color: 0x0b0d18, alpha: 0.95 }).stroke({ color: GREY, width: 2, alpha: 0.55 });
        post.moveTo(x - 6, y - 6).lineTo(x + 6, y + 6).moveTo(x + 6, y - 6).lineTo(x - 6, y + 6).stroke({ color: RED, width: 3, cap: 'round' });
        post.moveTo(x, y - 15).arc(x, y, 15, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * (1 - Math.min(1, dark / DARK))).stroke({ color: GREY, width: 3, alpha: 0.9 });
        return;
      }
      post.circle(x, y, on ? 11 : 8.5).fill(on ? WHITE : loose ? 0xd9a04a : 0x8a7448).stroke({ color: on ? GOLD : 0x3a3222, width: on ? 3.5 : 2.5 });
      this.#above.spot(x, y, on ? 74 : 34, GOLD, on ? 0.75 : 0.35);
      // Where the line can go from here.
      if (asks && to.includes(end) && !on && look?.path.includes(n) !== true) {
        const beat = motion.calm ? 0.5 : 0.5 + 0.5 * Math.sin(this.#time * 3.4);
        post.circle(x, y, 17 + 3 * beat).stroke({ color: GREEN, width: 2.5, alpha: 0.45 + 0.4 * beat });
      }
    });
  }

  /** A lamp that he is about to put out blinks, and a ring closes round it. His ships fly up to theirs. */
  #threaten(line: LineState, part: number): void {
    let ships = 0;
    for (const { lamp, by, left } of line.threats) {
      const { x, y } = spotOf(lamp), due = Math.max(0, left - part), p = by === 'plug' ? due / WARNING : due / (WARNING * 2), off = !motion.calm && (this.#time * BLINKS) % 1 < 0.45, r = 15 + 20 * p;
      if (off) this.#marks.circle(x, y, 11).fill({ color: 0x140c0c, alpha: 0.85 });
      this.#marks.circle(x, y, r).stroke({ color: RED, width: 4, alpha: 0.95 });
      // Four teeth on the ring, so that it is not told by its colour alone.
      for (const [dx, dy] of [[0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]] as const) this.#marks.moveTo(x + dx * r, y + dy * r).lineTo(x + dx * (r - 8), y + dy * (r - 8));
      this.#marks.stroke({ color: RED, width: 4, cap: 'round' });
      this.#below.spot(x, y, 110, RED, 0.35);
      if (by !== 'ships') continue;
      for (const [k, ship] of this.#raiders.entries()) {
        const side = k === 0 ? -1 : 1, pose = along({ x: x - 330 + 60 * k, y: y - 420 }, { x: x - 180, y: y - 330 }, { x: x + side * 30, y: y - 190 }, { x: x + side * 20, y: y - 46 }, 1 - p);
        ship.view.visible = true;
        ship.view.alpha = Math.min(1, (1 - p) * 6);
        ship.pose(pose.x, pose.y, pose.heading);
        ship.burn(this.#above, 0.8, motion.calm ? 0 : 0.1 * Math.sin(this.#time * 29 + k));
      }
      ships += 1;
    }
    if (ships === 0) for (const { view } of this.#raiders) view.visible = false;
  }
  /** Whoever we asked comes in from the side, and his ships turn round. */
  #leave(dt: number): void {
    for (const { view } of Object.values(this.#friends)) view.visible = false;
    const gone = this.#gone;
    if (gone === null) return;
    gone.age += dt;
    if (gone.age > 3.2) { this.#gone = null; return; }
    const { from: { x, y }, met, age } = gone, p = age / 3.2;
    for (const [k, ship] of this.#raiders.entries()) {
      const side = k === 0 ? -1 : 1, pose = along({ x: x + side * 20, y: y - 46 }, { x: x + side * 26, y: y + 6 }, { x: x - 160, y: y - 40 + 30 * k }, { x: x - 460, y: y - 330 }, p);
      ship.view.visible = true;
      ship.view.alpha = 1 - ease(p, 0.75, 1);
      ship.pose(pose.x, pose.y, pose.heading);
      ship.burn(this.#above, 1, 0);
    }
    if (met === null) return;
    const friend = this.#friends[met], pose = along({ x: x + 380, y: y + 60 }, { x: x + 150, y: y + 30 }, { x: x - 40, y: y - 60 }, { x: x - 430, y: y - 260 }, ease(p));
    friend.view.visible = true;
    friend.pose(pose.x, pose.y, pose.heading);
    friend.burn(this.#above, 0.9, 0);
  }

  /** What the thumb is drawing. The lamp it would reach shines wider than a finger is. */
  #drawn(line: LineState, { path, next, at }: LineLook): void {
    const { scale, position } = this.#world, finger = { x: (at.x - position.x) / scale.x, y: (at.y - position.y) / scale.y }, last = path.at(-1), dash = path.length > 1;
    if (dash) path.forEach((n, i) => { const before = path[i - 1]; if (before !== undefined) { this.#stretch(spotOf(before), spotOf(n), GREEN, 4, 0.9); this.#below.beam(spotOf(before), spotOf(n), 22, GREEN, 0.4); } });
    if (last === undefined) return;
    const to = next === null ? finger : spotOf(next);
    this.#stretch(spotOf(last), to, GREEN, 4, 0.9);
    this.#above.spot(finger.x, finger.y, 60, GREEN, 0.35);
    if (next === null) return;
    const wide = 40 / scale.x, can = laid(line, [...path, next]) !== null || !line.cord.includes(path[0] ?? -1), tint = isLit(line, next) ? GREEN : ICE;
    this.#marks.circle(to.x, to.y, wide).stroke({ color: can ? tint : GREY, width: 4, alpha: 1 });
    for (let n = 0; n < 8; n += 1) { const turn = (n / 8) * 2 * Math.PI; this.#marks.moveTo(to.x + Math.cos(turn) * (wide + 5), to.y + Math.sin(turn) * (wide + 5)).lineTo(to.x + Math.cos(turn) * (wide + 13), to.y + Math.sin(turn) * (wide + 13)); }
    this.#marks.stroke({ color: can ? tint : GREY, width: 3, cap: 'round' });
    this.#above.spot(to.x, to.y, 150, tint, 0.7);
  }

  /** The three ferries: at their piers, on their way, and up there with the call between them. */
  #fly(line: LineState, dt: number): void {
    line.ferries.forEach(({ state, lamp, left }, n) => {
      const ship = this.#ferries[n], here = this.#where[n], berth = BERTHS[n];
      if (ship === undefined || here === undefined || berth === undefined) return;
      const out = state === 'going' || state === 'there', goal = out ? { x: spotOf(lamp).x, y: spotOf(lamp).y - 4 } : berth, dx = goal.x - here.x, dy = goal.y - here.y, far = Math.hypot(dx, dy), soon = state === 'going' ? Math.max(0.15, left / SAILS) : 0.6;
      const go = motion.calm ? 1 : 1 - Math.exp((-dt * 2.6) / soon);
      here.x += dx * go;
      here.y += dy * go;
      const wanted = far > 6 ? Math.atan2(dy / 0.625, dx) : out ? 0.4 : OUTWARDS, off = Math.atan2(Math.sin(wanted - here.heading), Math.cos(wanted - here.heading));
      here.heading += off * (1 - Math.exp(-dt * 5));
      ship.pose(here.x, here.y, here.heading);
      ship.body.tint = state === 'hurt' ? 0x6a6470 : dim(DUSK.ground, 0.5);
      if (far > 6) ship.burn(this.#above, 0.8, 0);
      if (state === 'hurt') { if (!motion.calm && Math.random() < dt * 2) this.#effects.puff(here.x, here.y, 26, 1.6); return; }
      const bow = ship.spot(0.6, 0, 0.2);
      this.#above.spot(bow.x, bow.y, 22, WHITE, 0.8);
      if (state === 'there') { this.#marks.circle(spotOf(lamp).x, spotOf(lamp).y, 21).stroke({ color: ICE, width: 3, alpha: 0.9 }); this.#above.spot(spotOf(lamp).x, spotOf(lamp).y, 70, GOLD, 0.7); }
    });
  }

  heard(): readonly Noise[] { return this.#noises.splice(0); }
  destroy(): void { for (const view of [this.#sky, this.#shade, this.#world]) { this.#app.stage.removeChild(view); view.destroy({ children: true }); } }
}
