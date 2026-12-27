/** Beside the harbour: at its gate, and while it is pushed in, one deck after another. It reads the state and never changes it. */
import { Container, Graphics, Sprite, type Application } from 'pixi.js';
import { ground, TAU, type Point } from '@game/board';
import { betweenPush, coverOf, DECKS, FERRIES, nearest, pushedIn, RANGE, WIDE, type Push, type Threat } from '@game/push';
import { PUSHED_TO } from '@game/harbour';
import { inPicture } from '@game/raid';
import { colonyAt, type GameState } from '@game/state';
import type { GameEvent } from '@game/systems';
import { place, type Art } from '../art';
import { Effects } from '../Effects';
import { dim, DUSK } from '../gloom';
import { gunOf, headOf, muzzlesOf, pointHead } from '../guns';
import { Lights } from '../Lights';
import { motion } from '../motion';
import { along, type Pose } from '../paths';
import { RockPicture } from '../Rock';
import type { Scene } from '../scene';
import { Turned } from '../Turned';
import { Beside } from './Beside';
import { BERTHS, FERRY, Harbour, harbourOf, HORNS, LOCKS } from './Harbour';
import { Joint, seamAt } from './Joint';
import { BURNS, WINDOWS, type Noise } from './Meeting';
import { fitAll } from './pieces';

/** What the player holds over it: nothing. */
export type DockLook = null;

/** Where the harbour lies from ours when they touch, and how far off it is while we wait at its gate. */
const TOUCH: Point = { x: -246, y: -154 };
const AT_THE_GATE = 44;
/** Everything of the pair that has to be on the screen, in pixels of the board. */
const WIDTH = 684, HIGH = 590;
/** Evening, so that every lamp counts. */
const EVENING = 0.62;
const AMBER = 0xffb45a, GREEN = 0x6dffb0, HOT = 0xff6a2a;
/** Seconds between two rounds of our guns, between two calls of the horns, and between two showers of sparks. Nothing here flashes more than three times a second. */
const ROUND = 0.34, HORN = 1.6, SPARKS = 0.34;
/** Seconds that a ferry takes to be out of sight, and somebody from the lock to its ramp. */
const AWAY = 7, WALK = 3.4;
/** Seconds after everything has stopped until the light in Odo's kitchen goes out as well. It is the last. */
const KITCHEN = 2.6;
/** Seconds that it takes to step back, once it is over, until all of Concord is on the screen. */
const STEPS_BACK = 5;
const GUN = gunOf('turret'), GUN_SIZE = 1;

const ease = (p: number, from = 0, to = 1): number => { const q = Math.max(0, Math.min(1, (p - from) / (to - from))); return q * q * (3 - 2 * q); };
const chance = (n: number): number => { const far = Math.sin(n * 127.1 + 311.7) * 43758.5453; return far - Math.floor(far); };
/** How both of them fit between the panels: ours low, and the harbour over its left shoulder. */
function fitBoth(gap: number, width: number, height: number, top: number, bottom: number): { readonly x: number; readonly y: number; readonly scale: number } {
  const free = Math.max(200, height - top - bottom), scale = Math.min(width / WIDTH, free / (HIGH + 0.45 * gap)), over = Math.max(0, free - (HIGH + gap) * scale);
  return { x: width / 2 + 140 * scale, y: height - bottom - over / 2 - 226 * scale, scale };
}
/** The same for a picture that has the harbour in its middle, while we lie at its gate. */
export function atTheGate(width: number, height: number, top: number, bottom: number): { readonly x: number; readonly y: number; readonly scale: number } {
  const { x, y, scale } = fitBoth(AT_THE_GATE, width, height, top, bottom);
  return { x: x + (TOUCH.x - AT_THE_GATE * 0.1) * scale, y: y + (TOUCH.y - AT_THE_GATE) * scale, scale };
}
/** A place on our edge, from its left corner over the far one to its right one. */
const edge = (lane: number): Point => ({ x: lane * WIDE * 1.1, y: -116 * (1 - Math.abs(lane)) - 2 });
/** The way that one of his comes down on us: from beyond the harbour, bow first. */
const wayOf = ({ lane, kind }: Threat): readonly [Point, Point, Point, Point] => {
  const to = edge(lane), high = kind === 'ship' ? 34 : 6;
  return [{ x: lane * 120 - 60, y: -720 }, { x: lane * 60 - 90, y: -470 }, { x: to.x * 1.1, y: to.y - 230 }, { x: to.x, y: to.y - high }];
};
const poseOf = (threat: Threat): Pose => along(...wayOf(threat), 1 - threat.left / threat.flight);

interface Leaver { readonly ship: Turned; readonly from: Point; readonly high: number; age: number }
interface Walker { readonly from: Point; readonly to: Point; age: number }

export class Dock implements Scene<DockLook> {
  readonly #app: Application;
  readonly #art: Art;
  readonly #sky: Sprite;
  readonly #shade = new Graphics();
  readonly #dust = new Graphics();
  readonly #world = new Container();
  readonly #near = new Container();
  readonly #harbour: Harbour;
  readonly #marks = new Graphics();
  readonly #below: Lights;
  readonly #above: Lights;
  readonly #effects: Effects;
  readonly #ferries: Leaver[] = [];
  readonly #walkers: Walker[] = [];
  readonly #ships: Turned[] = [];
  readonly #gun = new Container();
  readonly #head: Sprite | null;
  #ours: RockPicture | null = null;
  #beside: Beside | null = null;
  #joint: Joint | null = null;
  #noises: Noise[] = [];
  /** What is free for the picture, and how much of it the panel really covers. */
  #room = { top: 0, bottom: 0 };
  #covered = 0;
  #time = 0;
  #passed = 0;
  /** Where our gun looks, how far its last round has pushed it back, and what of all this is due again. */
  #aim = -Math.PI / 2;
  #kick = 0;
  #due = { round: 0, horn: 0, spark: 0, grind: 0, roar: 0, walk: 0 };
  #barrel = 0;
  #push = 0;
  #off: Point = TOUCH;
  /** How far we have stepped back to see all of Concord, from 0 to 1. */
  #back = 0;

  constructor(app: Application, art: Art) {
    this.#app = app;
    this.#art = art;
    this.#sky = new Sprite(art.still('sky-war'));
    this.#harbour = new Harbour(art);
    this.#below = new Lights(art.glow);
    this.#above = new Lights(art.glow);
    this.#effects = new Effects(art);
    this.#effects.view.tint = 0xe6d2d6;
    const base = place(new Sprite(art.still('turret_base')), 'turret_base');
    this.#head = GUN === undefined ? null : headOf(GUN);
    this.#gun.addChild(base, ...(this.#head === null ? [] : [this.#head]));
    this.#gun.scale.set(GUN_SIZE);
    this.#gun.visible = false;
    this.#world.addChild(this.#harbour.view, this.#below.view, this.#near, this.#marks, this.#gun, this.#effects.view, this.#above.view);
    app.stage.addChild(this.#sky, this.#shade, this.#dust, this.#world);
  }

  resize(top: number, bottom: number): void {
    if (bottom > 0) this.#covered = bottom;
    this.#room = { top, bottom: this.#room.bottom || this.#covered };
    const { width, height } = this.#app.screen, cover = Math.max(width / 390, height / 844);
    this.#sky.width = 390 * cover;
    this.#sky.height = 844 * cover;
    this.#sky.x = (width - this.#sky.width) / 2;
    this.#shade.clear().rect(0, 0, width, height).fill({ color: 0x05060d, alpha: 0.34 });
  }
  #frame(gap: number, all: readonly Point[]): void {
    const { width, height } = this.#app.screen, { top, bottom } = this.#room, near = fitBoth(gap, width, height, top, bottom);
    const fit = fitAll(all, width, height, top, bottom), p = ease(this.#back), mix = (from: number, to: number): number => from + (to - from) * p;
    this.#world.scale.set(mix(near.scale, fit.scale));
    this.#world.position.set(mix(near.x, fit.x), mix(near.y, fit.y));
  }

  /** What becomes of whatever he sends, and of whoever leaves. */
  events({ harbour: { push } }: GameState, _rock: number, events: readonly GameEvent[]): void {
    for (const event of events) {
      if (event.type === 'ferryOut') this.#cast(event.deck, event.inside);
      if (event.type === 'street' && event.now === 'dark') this.#noises.push('dark');
      if (event.type !== 'threat') continue;
      const at = edge(event.lane);
      if (event.now === 'through') {
        this.#effects.blast(at.x, at.y, event.kind === 'ship' ? 24 : 19);
        this.#noises.push('fall');
        continue;
      }
      const met = push?.threats.find(({ lane, state }) => state === 'stopped' && lane === event.lane);
      if (met !== undefined) this.#pop(poseOf(met), event.kind);
      this.#noises.push(event.kind === 'shot' ? 'burst' : 'back');
    }
  }

  draw(state: GameState, _rock: number, _look: DockLook, part: number, dt: number): void {
    const { harbour } = state, push = harbour.push === undefined ? null : betweenPush(harbour.push, part);
    this.#time += dt;
    this.#wake(state);
    const byForce = harbour.end === 'force', gap = push?.gap ?? (byForce ? 0 : AT_THE_GATE), p = push === null ? Number(byForce && harbour.settled) : pushedIn(push);
    // The gate is nearer to us than anything else there, and it goes under first.
    this.#off = { x: TOUCH.x + (PUSHED_TO.x - TOUCH.x) * p - gap * 0.1, y: TOUCH.y + (PUSHED_TO.y - TOUCH.y) * p - gap + (motion.calm || gap === 0 ? 0 : Math.sin(this.#time * 0.45) * 2) };
    this.#harbour.view.position.set(this.#off.x, this.#off.y);
    this.#back = harbour.settled ? (motion.calm ? 1 : Math.min(1, this.#back + dt / STEPS_BACK)) : 0;
    // Once all is over people say more and less by turns, and the picture follows the panel slowly.
    this.#room.bottom += (this.#covered - this.#room.bottom) * (harbour.settled && !motion.calm ? 1 - Math.exp(-dt * 2) : 1);
    this.#frame(gap, [this.#off, ...state.joining.pieces.map(({ at }) => at)]);
    this.#below.begin();
    this.#above.begin();
    this.#marks.clear();
    const left = push === null ? BERTHS.length : FERRIES.slice(push.deck + (push.phase === 'pushing' ? 1 : 0)).reduce((sum, n) => sum + n, 0) - (push.phase === 'clearing' ? (FERRIES[push.deck] ?? 0) - push.inside : 0);
    this.#harbour.update({ ...harbourOf(state), streets: harbour.streets, open: harbour.streets.every((street) => street === 'open'), ferries: Math.min(BERTHS.length, left), kitchen: !(byForce && harbour.settled) && (push === null || (push.phase !== 'resting' && (push.phase !== 'quiet' || push.since < KITCHEN))) }, 1, dt);
    this.#fly(push, dt);
    this.#burn(state, push, dt);
    if (push !== null) {
      if (push.phase === 'clearing') this.#siren(push, dt);
      this.#threaten(push, dt);
      this.#defend(push, coverOf(state), dt);
      this.#grind(push, dt);
      this.#bind(push, dt);
    }
    this.#windows(state, 0, { x: 0, y: 0 });
    // Whoever had it done to them has put their own light out.
    if (!(byForce && harbour.settled)) for (const { rock, at } of state.joining.pieces) this.#windows(state, rock, at);
    if (harbour.phase === 'gate') this.#crowd(harbour.heard);
    this.#depart(dt);
    this.#gun.visible = push !== null && push.phase !== 'quiet' && push.phase !== 'resting';
    this.#beside?.update(state, part, dt);
    this.#below.end();
    this.#above.end();
    this.#effects.update(dt);
  }
  /** Our rock, and whatever has become a part of it. */
  #wake(state: GameState): void {
    if (this.#ours !== null) return;
    this.#ours = new RockPicture(this.#art, state.rocks[0], 'home');
    this.#ours.view.tint = dim(DUSK.ground, EVENING);
    this.#near.addChild(this.#ours.view);
    if (state.joining.pieces.length === 0) return;
    this.#beside = new Beside(this.#art, state, 0, false);
    for (const view of [this.#beside.behind, this.#beside.between, this.#beside.before]) view.tint = dim(DUSK.ground, EVENING);
    this.#near.addChildAt(this.#beside.behind, 0);
    this.#near.addChild(this.#beside.between, this.#beside.before);
  }

  /** The light in the windows of one of our rocks, where anybody lives. */
  #windows(state: GameState, rock: number, at: Point): void {
    const colony = colonyAt(state, rock);
    if (colony === undefined || colony.people === 0) return;
    for (const { kind, cell, on } of colony.buildings) {
      const high = WINDOWS[kind], p = inPicture(ground(cell));
      if (high === undefined || !on) continue;
      this.#above.spot(at.x + p.x, at.y + p.y - high, 54, AMBER, 0.34);
      this.#above.spot(at.x + p.x, at.y + p.y - high, 18, 0xffe6b0, 0.5);
    }
  }

  /** Everybody who has come to the gate to hear, each with a lantern. The more of it they believe, the more of them there are. */
  #crowd(heard: number): void {
    for (let n = 0; n < Math.round(6 + 22 * heard); n += 1) {
      const side = chance(n + 5), back = 16 + 46 * chance(n + 41), x = this.#off.x + 70 + 84 * side - back * 0.8, y = this.#off.y + 48 - 53 * side - back * 0.5 + (motion.calm ? 0 : Math.sin(this.#time * 0.8 + n * 2.1) * 0.8);
      this.#above.spot(x, y, 18, AMBER, 0.5);
      this.#above.spot(x, y, 5, 0xfff2d0, 0.95);
    }
  }

  /** Dust that we pass, slower as we do. */
  #fly(push: Push | null, dt: number): void {
    this.#passed += dt * (push?.phase === 'closing' ? push.speed : 0);
    const { width, height } = this.#app.screen;
    this.#dust.clear();
    for (let n = 0; n < 30; n += 1) {
      const near = 0.3 + chance(n) * 0.9;
      this.#dust.circle(chance(n + 20) * width, ((chance(n + 60) + this.#passed * 0.0024 * near) % 1.06) * height, 0.7 + near * 0.9).fill({ color: 0xcfe0ff, alpha: 0.2 + near * 0.3 });
    }
  }
  #burn(state: GameState, push: Push | null, dt: number): void {
    const wanted = push === null ? 0 : push.phase === 'closing' ? (push.on ? 0.1 : 0.9) : push.phase === 'pushing' ? 1.15 * push.power : 0;
    this.#push += (wanted - this.#push) * (1 - Math.exp(-dt * 2.4));
    for (const p of this.#ours?.update(state.rocks[0], dt, this.#push < 0.03 ? 0 : this.#push) ?? []) if (Math.random() < dt * 2) this.#effects.puff(p.x, p.y, 34, 1.6);
    this.#due.roar -= dt;
    if (this.#push > 0.35 && this.#due.roar <= 0) { this.#due.roar = 1; this.#noises.push('roar'); }
  }

  /** The horns call, and the people of the deck in front of us walk to the ferries with their lanterns. */
  #siren(push: Push, dt: number): void {
    const turn = motion.calm ? 0.5 : 0.5 + 0.5 * Math.sin(push.since * TAU / HORN), at = this.#off;
    for (const { x, y } of HORNS) {
      this.#above.spot(at.x + x, at.y + y - 30, 74, AMBER, 0.35 + 0.45 * turn);
      this.#above.spot(at.x + x, at.y + y - 30, 15, 0xfff0c8, 0.9);
    }
    this.#due.horn -= dt;
    if (this.#due.horn <= 0) {
      this.#due.horn = HORN;
      this.#noises.push('siren');
      if (!motion.calm) for (const { x, y } of HORNS) this.#effects.ring(at.x + x, at.y + y - 30, 190, 0xffc880, 1.3);
    }
    this.#due.walk -= dt;
    const from = LOCKS[push.deck];
    if (this.#due.walk > 0 || push.inside === 0 || from === undefined) return;
    this.#due.walk = 0.3;
    this.#walkers.push({ from: { x: from.x + (Math.random() - 0.5) * 24, y: from.y + (Math.random() - 0.5) * 12 }, to: BERTHS[Math.floor(Math.random() * BERTHS.length)] ?? from, age: 0 });
  }
  /** One of them casts off. The nearest berth is filled again for as long as there are any left. */
  #cast(deck: number, inside: number): void {
    const from = BERTHS[(deck + inside) % BERTHS.length], ship = new Turned(this.#art, 'ferry', FERRY);
    if (from === undefined) return;
    ship.body.tint = dim(DUSK.ground, 0.5);
    this.#world.addChildAt(ship.view, this.#world.getChildIndex(this.#effects.view));
    this.#ferries.push({ ship, from: { x: this.#off.x + from.x, y: this.#off.y + from.y }, high: chance(deck * 7 + inside), age: 0 });
    this.#noises.push('boat');
  }
  #depart(dt: number): void {
    for (let n = this.#ferries.length - 1; n >= 0; n -= 1) {
      const ferry = this.#ferries[n];
      if (ferry === undefined) continue;
      ferry.age += dt;
      const { ship, from, high, age } = ferry, p = age / AWAY;
      if (p >= 1) { ship.view.destroy({ children: true }); this.#ferries.splice(n, 1); continue; }
      // Out over the edge of the dock nose first, and up and away to the left.
      const pose = along(from, { x: from.x - 90, y: from.y + 56 }, { x: from.x - 250, y: from.y - 20 }, { x: from.x - 330, y: from.y - 330 - 130 * high }, p ** 1.5);
      ship.pose(pose.x, pose.y, pose.heading);
      ship.burn(this.#above, 0.4 + 0.5 * Math.min(1, age), motion.calm ? 0 : 0.1 * Math.sin(age * BURNS));
      const bow = ship.spot(0.6, 0, 0.2);
      this.#above.spot(bow.x, bow.y, 26, 0xfff0c0, 0.75);
    }
    for (let n = this.#walkers.length - 1; n >= 0; n -= 1) {
      const walker = this.#walkers[n];
      if (walker === undefined) continue;
      walker.age += dt;
      const { from, to, age } = walker, p = age / WALK;
      if (p >= 1) { this.#walkers.splice(n, 1); continue; }
      const x = this.#off.x + from.x + (to.x - from.x) * p, y = this.#off.y + from.y + (to.y - from.y) * p, there = Math.min(1, p * 8, (1 - p) * 8);
      this.#above.spot(x, y, 16, AMBER, 0.55 * there);
      this.#above.spot(x, y, 5, 0xfff2d0, 0.95 * there);
    }
  }

  /** Everything that he throws at us, each with the place where it will come down marked long before it is there. */
  #threaten(push: Push, dt: number): void {
    let ships = 0;
    for (const [n, threat] of push.threats.entries()) {
      const { kind, lane, left, flight, state, age, held } = threat, at = edge(lane), coming = state === 'coming', pose = poseOf(threat);
      if (coming) {
        const near = 1 - left / flight, reach = left <= RANGE, tint = held > 0 ? GREEN : reach ? 0xff5a4a : AMBER, wide = 26 + 40 * (1 - near);
        this.#marks.ellipse(at.x, at.y, wide, wide * 0.62).stroke({ color: tint, width: 4, alpha: 0.5 + 0.45 * near }).ellipse(at.x, at.y, 24, 15).fill({ color: tint, alpha: 0.16 }).stroke({ color: tint, width: 3.4, alpha: 0.95 });
        this.#below.spot(at.x, at.y, 96, tint, 0.25 + 0.3 * near);
      }
      if (kind === 'shot') { if (coming) this.#shot(pose); continue; }
      const ship = this.#ship(ships), away = age / 3;
      ships += 1;
      // Once our guns have found it, it turns round in its own length and more, and goes home. So does one that has dropped what it had.
      const side = lane < 0 ? -1 : 1, now = coming ? pose : along(pose, { x: pose.x + Math.cos(pose.heading) * 70, y: pose.y + Math.sin(pose.heading) * 46 }, { x: pose.x + side * 170, y: pose.y - 30 }, { x: pose.x + side * 260, y: pose.y - 420 }, away ** 1.2);
      ship.view.visible = coming || away < 1;
      ship.view.alpha = coming ? Math.min(1, (flight - left) * 3) : 1 - ease(away, 0.7, 1);
      ship.pose(now.x, now.y, now.heading);
      ship.burn(this.#above, coming ? 0.75 : 1, motion.calm ? 0 : 0.12 * Math.sin(this.#time * BURNS + n));
      if (state === 'stopped' && Math.random() < dt * 9) this.#effects.puff(now.x, now.y, 30, 1.2, 14);
    }
    for (const ship of this.#ships.slice(ships)) ship.view.visible = false;
  }
  #ship(n: number): Turned {
    const known = this.#ships[n];
    if (known !== undefined) return known;
    const ship = new Turned(this.#art, 'raider', 1.05);
    this.#world.addChildAt(ship.view, this.#world.getChildIndex(this.#effects.view));
    this.#ships.push(ship);
    return ship;
  }
  /** A round of light with a trail behind it. */
  #shot({ x, y, heading }: Pose): void {
    const dx = Math.cos(heading), dy = Math.sin(heading) * 0.625, long = Math.hypot(dx, dy) || 1, tail = { x: x - (dx / long) * 74, y: y - (dy / long) * 74 };
    this.#above.beam({ x, y }, tail, 15, HOT, 0.85);
    this.#above.beam({ x, y }, { x: (x + tail.x) / 2, y: (y + tail.y) / 2 }, 8, 0xffe9c0, 0.95);
    this.#above.spot(x, y, 44, HOT, 0.8);
    this.#above.spot(x, y, 15, 0xffffff, 1);
  }
  /** A shot bursts in the air. A ship only has sparks to show for it. */
  #pop({ x, y }: Point, kind: Threat['kind']): void {
    if (kind === 'shot') this.#effects.flash(x, y, 110, 0xffc27a, 0.3);
    this.#effects.sparks(x, y, 12, 62, 0xffd08a);
    this.#effects.puff(x, y, 40, 1.4, 18);
  }

  /** Our gun rides along our edge to where the thumb wants it, and fires at whatever it covers. */
  #defend(push: Push, cover: number, dt: number): void {
    if (GUN === undefined || this.#head === null || push.phase === 'quiet' || push.phase === 'resting') return;
    const at = edge(push.guns), target = push.threats.filter(({ state, left, lane }) => state === 'coming' && left <= RANGE && Math.abs(lane - push.guns) <= cover).sort((a, b) => a.left - b.left)[0], next = target ?? nearest(push);
    this.#gun.position.set(at.x, at.y);
    // What it covers is lit along the edge, so that anybody sees whether it is enough.
    const lit = target === undefined ? 0x8fd0ff : GREEN, from = Math.max(-1, push.guns - cover), to = Math.min(1, push.guns + cover);
    for (let n = 0; n <= 8; n += 1) { const p = edge(from + ((to - from) * n) / 8); this.#below.spot(p.x, p.y, 34, lit, 0.5); }
    const arc = [from, ...(from < 0 && to > 0 ? [0] : []), to].map(edge);
    arc.forEach((p, n) => { if (n === 0) this.#marks.moveTo(p.x, p.y); else this.#marks.lineTo(p.x, p.y); });
    this.#marks.stroke({ color: lit, width: 3.5, alpha: 0.9, cap: 'round', join: 'round' });
    if (next !== undefined) {
      const { x, y } = poseOf(next), wanted = Math.atan2((y - at.y) / 0.625, x - at.x), off = Math.atan2(Math.sin(wanted - this.#aim), Math.cos(wanted - this.#aim));
      this.#aim += off * (1 - Math.exp(-dt * 9));
    }
    this.#kick = Math.max(0, this.#kick - dt * 9);
    pointHead(this.#head, this.#art, GUN, this.#aim, this.#kick);
    this.#due.round -= dt;
    if (target === undefined) return;
    const ends = muzzlesOf(GUN, this.#aim), end = ends[this.#barrel % Math.max(1, ends.length)] ?? { x: 0, y: 0 }, muzzle = { x: at.x + end.x * GUN_SIZE, y: at.y + end.y * GUN_SIZE }, goal = poseOf(target);
    // A stream of tracers runs up to it, and never blinks.
    for (let n = 0; n < 4; n += 1) {
      const p = (this.#time * 3 + n / 4) % 1, on = (q: number): Point => ({ x: muzzle.x + (goal.x - muzzle.x) * q, y: muzzle.y + (goal.y - muzzle.y) * q });
      this.#above.beam(on(p), on(Math.min(1, p + 0.09)), 6, 0xffe7a6, 0.95);
    }
    this.#above.spot(muzzle.x, muzzle.y, 24, 0xffd27a, 0.6);
    if (this.#due.round > 0) return;
    this.#due.round = ROUND;
    this.#kick = 1;
    this.#barrel += 1;
    this.#effects.sparks(goal.x, goal.y, 3, 22, 0xffe0a0);
    this.#noises.push('round');
  }

  /** Where the two of them grind: it glows, throws sparks and smokes, for as long as the thumb is down. */
  #grind(push: Push, dt: number): void {
    if (push.phase !== 'pushing' && push.heat < 0.02) return;
    const seam = (p: number): Point => { const { x, y } = seamAt(p); return { x: -x, y }; };
    for (let n = 0; n < 9; n += 1) {
      const p = seam((n + 0.5) / 9), bright = push.heat * (0.75 + 0.25 * chance(n + Math.floor(this.#time * 2)));
      this.#above.spot(p.x, p.y, 64, HOT, 0.6 * bright);
      this.#above.spot(p.x, p.y, 22, 0xffd9a0, 0.7 * bright * push.heat);
    }
    if (push.power < 0.15) return;
    this.#due.spark -= dt;
    this.#due.grind -= dt;
    if (this.#due.grind <= 0) { this.#due.grind = 0.85; this.#noises.push('grind'); }
    if (this.#due.spark > 0) return;
    this.#due.spark = SPARKS;
    const p = seam(Math.random());
    this.#effects.sparks(p.x, p.y, 5, 48, 0xffb066);
    this.#effects.puff(p.x, p.y, 50, 2, 26);
    if (Math.random() < 0.4) this.#effects.debris(p.x, p.y, 3, 40);
  }
  /** Broken stone comes up out of the seam, and once it is over plates are laid across. */
  #bind(push: Push, dt: number): void {
    if (push.phase === 'closing') return;
    if (this.#joint === null) {
      this.#joint = new Joint(this.#art, 'pushed', PUSHED_TO);
      this.#joint.view.tint = dim(DUSK.ground, EVENING);
      this.#near.addChild(this.#joint.view);
    }
    const across = push.phase === 'quiet' ? push.since / 4 : push.phase === 'resting' ? 1 : 0;
    for (const { x, y } of this.#joint.update(dt, across, Math.min(1, (push.deck + push.worked) / DECKS), push.heat)) { this.#effects.puff(-x, y + 6, 52, 1.8, 14); this.#noises.push('laid'); }
  }

  heard(): readonly Noise[] { return this.#noises.splice(0); }
  destroy(): void { for (const view of [this.#sky, this.#shade, this.#dust, this.#world]) { this.#app.stage.removeChild(view); view.destroy({ children: true }); } }
}
