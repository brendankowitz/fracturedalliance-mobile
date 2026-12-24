/** The belt from above: rocks, the ways between them, and whatever crosses the dark. It reads the game's state and never changes it. */
import { Container, Graphics, Sprite, Text, type Application } from 'pixi.js';
import { FLAT, TAU, type Point } from '@game/board';
import type { BeltRock } from '@game/belt';
import { DAY } from '@game/content';
import { endsOf, inSight, type Journey, type JourneyKind } from '@game/journeys';
import { STANDARD } from '@game/rules';
import { lanes } from '@game/shapes';
import { colonyAt, underAttack, type GameState, type Owner, type Side } from '@game/state';
import type { GameEvent } from '@game/systems';
import { seamArt, type Art, type Turning } from './art';
import { RAIDERS, Turned } from './Board';
import { Effects } from './Effects';
import type { Scene } from './scene';

/** What the player holds over it: a rock that was tapped, and a line that is being pulled from one of ours. */
export interface MapLook {
  readonly rock: number | null;
  /** The rock of ours that a line was pulled from to get there, if one was. */
  readonly from: number | null;
  readonly pull: {
    readonly from: number;
    /** The rock the line has caught, or null while it hangs from the finger. */
    readonly to: number | null;
    readonly finger: Point;
    readonly says: string;
    readonly more: string;
    readonly able: boolean;
  } | null;
}

/** Whose is whose, by colour and by shape. */
export const SIDES: Readonly<Record<Side, number>> = { us: 0xffc877, kryll: 0xff6a52, hollum: 0x7ff0b4, grund: 0x8fb4ff, helion: 0xf4ead2 };
const DANGER = 0xff4a34, LANE = 0x7488b8, HIDDEN = 0x46557f;
/** How high the card under the map is, which covers its lower part while a rock is held. */
const CARD = 135;
const SIDE_ROOM = 38, TOP_ROOM = 40, LOW_ROOM = 46;
/** A finger counts for the nearest rock, if it is as near as this. */
const REACH = 46;
const FONT = '"Chakra Petch", sans-serif';

const mix = (a: number, b: number, p: number): number => a + (b - a) * p;
const words = (size: number, fill: number): Text => new Text({ text: '', anchor: 0.5, style: { fontFamily: FONT, fontWeight: '700', fontSize: size, fill, stroke: { color: 0x05060d, width: 4, join: 'round' }, align: 'center' } });

/** The mark of an owner: a round lamp for us, a spike for the Kryll, a gem for the Hollum, a stone block for the Grund. */
function badge(pen: Graphics, owner: Owner, x: number, y: number, r: number): void {
  if (owner === 'us') pen.circle(x, y, r);
  else if (owner === 'kryll') pen.poly([x, y - r * 1.2, x + r * 1.15, y + r * 0.85, x - r * 1.15, y + r * 0.85]);
  else if (owner === 'hollum') pen.poly([x, y - r * 1.25, x + r * 1.1, y, x, y + r * 1.25, x - r * 1.1, y]);
  else pen.rect(x - r * 0.9, y - r * 0.9, r * 1.8, r * 1.8);
  pen.fill(SIDES[owner]).stroke({ color: 0x05060d, width: 2 });
}

/** The curve of a journey on the screen. Every one bows to its right, so there and back are two lines and nothing collides. */
interface Way { readonly a: Point; readonly b: Point; readonly bow: Point }
function wayOf(a: Point, b: Point): Way {
  return { a, b, bow: { x: (a.x + b.x) / 2 - (b.y - a.y) * 0.16, y: (a.y + b.y) / 2 + (b.x - a.x) * 0.16 } };
}
const on = ({ a, b, bow }: Way, p: number): Point => {
  const u = 1 - p;
  return { x: u * u * a.x + 2 * u * p * bow.x + p * p * b.x, y: u * u * a.y + 2 * u * p * bow.y + p * p * b.y };
};
/** Which way is forward there. */
const forward = ({ a, b, bow }: Way, p: number): Point => ({ x: (1 - p) * (bow.x - a.x) + p * (b.x - bow.x), y: (1 - p) * (bow.y - a.y) + p * (b.y - bow.y) });

const SHIPS: Readonly<Record<Exclude<JourneyKind, 'raid'>, Turning>> = { scout: 'scout', settlers: 'freighter', freighter: 'freighter', fleet: 'fighter', missiles: 'blast', agent: 'scout' };
const shipOf = ({ kind, side }: Journey): Turning => (kind === 'raid' ? RAIDERS[side] : SHIPS[kind]);
const isThreat = ({ kind }: Journey): boolean => kind === 'raid' || kind === 'missiles';

interface Drawn {
  readonly view: Container; readonly body: Sprite; readonly light: Sprite; readonly name: Text; readonly query: Text; readonly seams: Container;
  /** How far it has come out of the dark, from 0 to 1. */
  lit: number;
  readonly size: number;
}
interface Flown { readonly turned: Turned; readonly tail: Point[]; since: number }

export class BeltMap implements Scene<MapLook> {
  readonly #app: Application;
  readonly #art: Art;
  readonly #still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  readonly #view = new Container();
  readonly #sky = new Sprite();
  readonly #stars: readonly Graphics[] = [new Graphics(), new Graphics()];
  /** Everything that moves aside for the card. */
  readonly #world = new Container();
  readonly #lanes = new Graphics();
  readonly #mines = new Graphics();
  readonly #ways = new Graphics();
  readonly #rocks = new Container();
  readonly #air = new Container();
  readonly #marks = new Graphics();
  readonly #labels = new Container();
  readonly #effects: Effects;
  readonly #says = words(15, 0xffffff);
  readonly #more = words(13, 0xffc877);
  readonly #drawn = new Map<number, Drawn>();
  readonly #flown = new Map<number, Flown>();
  readonly #warnings = new Map<number, Text>();
  #skyName = '';
  #box = { left: SIDE_ROOM, top: TOP_ROOM, width: 1, height: 1 };
  #time = 0;
  #pan = 0;
  #mined: readonly Point[] = [];
  /** How long until the lanes are drawn again. On a slow orbit they change all the time. */
  #laneWait = 0;
  #state: GameState | null = null;

  constructor(app: Application, art: Art) {
    this.#app = app;
    this.#art = art;
    this.#effects = new Effects(art);
    this.#ways.blendMode = this.#lanes.blendMode = 'add';
    this.#says.anchor.set(0.5, 1);
    this.#more.anchor.set(0.5, 0);
    this.#world.addChild(this.#lanes, this.#mines, this.#ways, this.#rocks, this.#air, this.#effects.view, this.#marks, this.#labels, this.#says, this.#more);
    this.#view.addChild(this.#sky, ...this.#stars, this.#world);
    app.stage.addChild(this.#view);
  }

  resize(top: number, bottom: number): void {
    const { width, height } = this.#app.screen;
    this.#box = { left: SIDE_ROOM, top: top + TOP_ROOM, width: width - SIDE_ROOM * 2, height: Math.max(120, height - top - bottom - TOP_ROOM - LOW_ROOM) };
    this.#laneWait = 0;
    this.#fitSky();
    // Two sheets of stars, the nearer one brighter. They are scattered by a fixed rule, so that a turn of the screen does not reshuffle them.
    this.#stars.forEach((pen, near) => {
      pen.clear();
      for (let n = 0; n < 70; n += 1) {
        const x = (n * 0.618034 + near * 0.37) % 1, y = (n * 0.754878 + near * 0.21) % 1;
        pen.circle(x * width, y * height * 1.2, near === 1 ? 1.1 : 0.7).fill({ color: 0xdfe8ff, alpha: near === 1 ? 0.55 : 0.35 });
      }
    });
  }
  #fitSky(): void {
    const { width, height } = this.#app.screen, { texture } = this.#sky;
    this.#sky.scale.set(Math.max((width * 1.1) / texture.width, (height * 1.2) / texture.height));
  }
  /** The weather of this belt, and it stays dim, so that the rocks stand out. */
  #dress({ rules }: GameState): void {
    const name = rules.moreIce > 0 ? 'sky-frost' : rules.solarPower < STANDARD.solarPower ? 'sky-dust' : 'sky-home';
    if (name === this.#skyName) return;
    this.#skyName = name;
    this.#sky.tint = 0x8088a0;
    this.#art.later(name).then((picture) => { if (!this.#sky.destroyed) { this.#sky.texture = picture; this.#fitSky(); } }, () => undefined);
  }

  #at({ x, y }: Point): Point { const { left, top, width, height } = this.#box; return { x: left + (x / 100) * width, y: top + (y / 140) * height }; }
  /** Rocks are a little smaller where there is less room. */
  get #scale(): number { return Math.max(0.72, Math.min(1.05, this.#box.height / 440)); }

  /** The rock under a finger, or the nearest one to it. */
  rockAt({ x, y }: Point, reach = REACH): number | null {
    const near = (this.#state?.belt.map ?? []).map((rock) => { const p = this.#at(rock); return { id: rock.id, far: Math.hypot(p.x - x, p.y + this.#pan - y) }; }).sort((a, b) => a.far - b.far)[0];
    return near === undefined || near.far > reach ? null : near.id;
  }

  events(state: GameState, _rock: number, events: readonly GameEvent[]): void {
    const spot = (id: number): Point | null => { const rock = state.belt.map.find((other) => other.id === id); return rock === undefined ? null : this.#at(rock); };
    for (const event of events) {
      if (event.type === 'robbed') {
        const route = state.belt.routes.find(({ id }) => id === event.route), a = spot(route?.from ?? -1), b = spot(route?.to ?? -1);
        if (a !== null && b !== null) { const p = on(wayOf(a, b), 0.5); this.#effects.boom(p.x, p.y, 13); }
        continue;
      }
      if (event.type === 'delivered') {
        const p = spot(state.belt.routes.find(({ id }) => id === event.route)?.to ?? -1);
        if (p !== null) this.#effects.sparks(p.x, p.y, 10, 38, 0xffd98a);
        continue;
      }
      if (event.type !== 'lit' && event.type !== 'settled' && event.type !== 'salvage' && event.type !== 'claimed' && event.type !== 'given up' && event.type !== 'odd') continue;
      const p = spot(event.rock);
      if (p === null) continue;
      if (event.type === 'lit') this.#effects.flash(p.x, p.y, 170, 0xbfe6ff, 0.9);
      if (event.type === 'salvage' || event.type === 'odd') this.#effects.sparks(p.x, p.y, 14, 46, 0xffd98a);
      if (event.type === 'claimed') this.#effects.flash(p.x, p.y, 150, SIDES[event.who], 1);
      if (event.type === 'given up') this.#effects.boom(p.x, p.y, 16);
      if (event.type === 'settled') { this.#effects.flash(p.x, p.y, 160, SIDES.us, 1); for (let n = 0; n < 5; n += 1) this.#effects.puff(p.x + (n - 2) * 9, p.y + 12, 26, 1.2); }
    }
  }

  draw(state: GameState, _rock: number, look: MapLook, part: number, dt: number): void {
    const time = this.#time += dt;
    this.#state = state;
    this.#dress(state);
    this.#move(state, look, dt);
    this.#layLanes(state, dt);
    this.#layMines(state, time);
    this.#ways.clear();
    this.#marks.clear();
    for (const rock of state.belt.map) this.#drawRock(state, rock, look, dt);
    this.#drawJourneys(state, part, dt);
    this.#drawAmbush(state, part);
    this.#drawPull(look);
    this.#effects.update(dt);
  }

  /** Lifts the map when the card would cover the rock in hand. The sky follows more slowly, and drifts by itself. */
  #move(state: GameState, { rock: held }: MapLook, dt: number): void {
    const rock = state.belt.map.find(({ id }) => id === held), low = this.#box.top + this.#box.height + LOW_ROOM - CARD - 66;
    const goal = rock === undefined ? 0 : Math.min(0, low - this.#at(rock).y);
    this.#pan = this.#still ? goal : mix(this.#pan, goal, 1 - Math.exp(-dt * 9));
    this.#world.y = this.#pan;
    const drift = this.#still ? 0 : this.#time, { width, height } = this.#app.screen;
    this.#sky.position.set(-width * 0.05 + Math.sin(drift * 0.03) * width * 0.045, -height * 0.05 + this.#pan * 0.12 + Math.cos(drift * 0.023) * height * 0.03);
    this.#stars.forEach((pen, near) => { pen.position.set(Math.sin(drift * 0.05) * (near + 1) * 5, this.#pan * (0.25 + near * 0.25)); });
  }

  #layLanes(state: GameState, dt: number): void {
    this.#laneWait -= dt;
    if (this.#laneWait > 0) return;
    this.#laneWait = state.belt.shape === 'orbit' ? 0.2 : 3;
    const pen = this.#lanes.clear();
    for (const [one, other] of lanes(state.belt.map)) {
      const a = this.#at(one), b = this.#at(other), long = Math.hypot(b.x - a.x, b.y - a.y), known = one.seen && other.seen;
      for (let d = 30; d < long - 30; d += 9) pen.circle(mix(a.x, b.x, d / long), mix(a.y, b.y, d / long), 1.2);
      pen.fill({ color: LANE, alpha: known ? 0.62 : 0.3 });
    }
  }

  #layMines(state: GameState, time: number): void {
    const pen = this.#mines.clear(), { mines } = state.belt;
    // A field that has gone went off.
    for (const old of this.#mined) if (!mines.includes(old)) { const p = this.#at(old); this.#effects.boom(p.x, p.y, 14); this.#effects.boom(p.x + 13, p.y - 9, 8); }
    this.#mined = mines;
    for (const mine of mines) {
      const p = this.#at(mine), blink = this.#still ? 0.8 : 0.45 + 0.4 * Math.sin(time * 2.4 + mine.x);
      for (let n = 0; n < 7; n += 1) {
        const turn = (n / 7) * TAU + mine.y, far = n === 0 ? 0 : 9 + (n % 3) * 4, x = p.x + Math.cos(turn) * far, y = p.y + Math.sin(turn) * far * 0.8 + (this.#still ? 0 : Math.sin(time + n) * 1.4);
        pen.moveTo(x - 4, y).lineTo(x + 4, y).moveTo(x, y - 4).lineTo(x, y + 4).stroke({ color: 0x9aa4ba, width: 1.4 });
        pen.circle(x, y, 2.6).fill(0x5d6676).circle(x, y, 1.3).fill({ color: DANGER, alpha: blink });
      }
    }
  }

  #make(rock: BeltRock): Drawn {
    const view = new Container(), light = new Sprite(this.#art.glow), body = new Sprite(), name = words(13, 0xf4ead2), query = words(22, 0x9db4ff), seams = new Container();
    light.anchor.set(0.5);
    light.blendMode = 'add';
    query.text = '?';
    view.addChild(light, body, query);
    this.#rocks.addChild(view);
    this.#labels.addChild(name, seams);
    rock.rich.forEach((ore) => {
      const icon = new Sprite();
      icon.anchor.set(0.5);
      seams.addChild(icon);
      this.#art.later(`icon-${seamArt(ore)}`).then((picture) => { if (!icon.destroyed) { icon.texture = picture; icon.width = icon.height = 20; } }, () => undefined);
    });
    const size = { 'map-core': 132, 'map-wreck': 84, 'map-tribunal': 104, 'map-anvil': 86 }[rock.look as string] ?? 68;
    if (rock.look === 'map-anvil') body.anchor.set(0.5, 0.44); else body.anchor.set(0.5);
    this.#art.later(rock.look).then((picture) => { if (!body.destroyed) { body.texture = picture; body.scale.set(size / picture.width); } }, () => undefined);
    const made: Drawn = { view, body, light, name, query, seams, size, lit: rock.seen ? 1 : 0 };
    this.#drawn.set(rock.id, made);
    return made;
  }

  #drawRock(state: GameState, rock: BeltRock, look: MapLook, dt: number): void {
    const drawn = this.#drawn.get(rock.id) ?? this.#make(rock), p = this.#at(rock), { owner } = rock, scale = this.#scale, low = p.y + drawn.size * scale * 0.5 + 3;
    drawn.lit = this.#still ? Number(rock.seen) : Math.max(0, Math.min(1, drawn.lit + (rock.seen ? dt * 1.4 : -dt)));
    const { lit, view, body, light, name, query, seams } = drawn, shade = (dark: number, full: number): number => Math.round(mix(dark, full, lit));
    view.position.set(p.x, p.y);
    view.scale.set(scale);
    body.tint = (shade(0x3a, 0xff) << 16) | (shade(0x48, 0xff) << 8) | shade(0x78, 0xff);
    light.width = light.height = drawn.size * (owner === null ? 1.5 : 1.9);
    light.tint = owner === null ? (rock.seen ? 0x5a78b8 : HIDDEN) : SIDES[owner];
    light.alpha = owner === null ? 0.16 + 0.1 * lit : 0.36;
    query.visible = lit < 0.5 || rock.find;
    // Something odd still waits here, though the rock itself has been seen.
    query.style.fill = lit >= 0.5 ? 0xffc877 : 0x9db4ff;
    query.position.set(lit >= 0.5 ? drawn.size * 0.34 : 0, lit >= 0.5 ? -drawn.size * 0.3 : 0);
    name.text = rock.seen ? rock.name : '';
    name.position.set(p.x + (owner === null ? 0 : 8), low + 8);
    if (owner !== null) badge(this.#marks, owner, name.x - name.width / 2 - 7, name.y, 5.5);
    seams.visible = lit > 0.9;
    const many = seams.children.length;
    seams.children.forEach((icon, n) => { icon.position.set(p.x + (n - (many - 1) / 2) * 19, low + 25); });

    const colony = colonyAt(state, rock.id), pulse = this.#still ? 0.5 : 0.5 + 0.5 * Math.sin(this.#time * 6), r = drawn.size * scale * 0.52;
    if (owner === 'us' && colony !== undefined && underAttack(colony)) this.#marks.circle(p.x, p.y, r + 4 + pulse * 6).stroke({ color: DANGER, width: 3, alpha: 1 - pulse * 0.5 });
    if (look.rock === rock.id || look.pull?.from === rock.id) this.#marks.circle(p.x, p.y, r + 3).stroke({ color: 0xffffff, width: 2, alpha: 0.9 });
  }

  /** Dots along a curve from one part of it to another. They run forward, when anything may move. */
  #dots(way: Way, from: number, to: number, color: number, alpha: number, size = 1.6): void {
    const long = Math.hypot(way.b.x - way.a.x, way.b.y - way.a.y), step = 9 / Math.max(20, long), run = this.#still ? 0 : (this.#time * 0.9) % 1;
    for (let q = from + run * step; q < to; q += step) { const p = on(way, q); this.#ways.circle(p.x, p.y, size); }
    this.#ways.fill({ color, alpha });
  }

  #drawJourneys(state: GameState, part: number, dt: number): void {
    const seen = new Set<number>();
    for (const journey of state.belt.journeys) {
      if (!inSight(state, journey)) continue;
      seen.add(journey.id);
      const [from, to] = endsOf(state, journey), way = wayOf(this.#at(from), this.#at(to)), gone = Math.min(1, (state.tick + part - journey.left) / Math.max(1, journey.due - journey.left));
      const danger = isThreat(journey) && colonyAt(state, journey.to)?.owner === 'us', color = danger ? DANGER : SIDES[journey.side];
      // It lifts off the rock it leaves and sinks on to the one it reaches.
      const p = on(way, gone), ahead = forward(way, gone), near = journey.from === null ? 1 : Math.min(1, gone * 9), size = Math.min(near, (1 - gone) * 9, 1);
      this.#dots(way, gone, 0.93, color, danger ? 0.95 : 0.6, danger ? 2.6 : 1.6);
      if (danger) this.#threat(state, journey, way, gone);
      this.#fly(journey.id, shipOf(journey), p, ahead, 0.35 + 0.65 * size, Math.min(1, size * 3), color, dt, danger ? 0.52 : 0.46);
    }
    for (const [id, text] of this.#warnings) if (!seen.has(id)) { text.destroy(); this.#warnings.delete(id); }
    const { ambush } = state.belt;
    for (const [id, flown] of this.#flown) if (!seen.has(id) && !(ambush !== null && id < 0)) { flown.turned.view.destroy({ children: true }); this.#flown.delete(id); }
  }

  /** An attack on a rock of ours: a thick red line with arrowheads running down it, sights on the rock, and the days left. */
  #threat({ tick }: GameState, { id, due }: Journey, way: Way, gone: number): void {
    const run = this.#still ? 0.5 : (this.#time * 0.5) % 1, beat = this.#still ? 0.6 : 0.5 + 0.5 * Math.sin(this.#time * 7), { b } = way;
    this.#curve(way, gone, 1); this.#ways.stroke({ color: DANGER, width: 9, alpha: 0.16 + beat * 0.16 });
    for (let n = 0; n < 3; n += 1) {
      const q = gone + (1 - gone) * ((n + run) / 3), p = on(way, q), f = forward(way, q), long = Math.hypot(f.x, f.y) || 1, x = f.x / long, y = f.y / long;
      // None run under the words at the end.
      if (Math.hypot(p.x - b.x, p.y - b.y) < 78 * this.#scale) continue;
      this.#marks.moveTo(p.x - x * 6 - y * 7, p.y - y * 6 + x * 7).lineTo(p.x + x * 5, p.y + y * 5).lineTo(p.x - x * 6 + y * 7, p.y - y * 6 - x * 7).stroke({ color: 0xffb0a2, width: 3, cap: 'round', join: 'round' });
    }
    const r = 41 * this.#scale + beat * 5;
    this.#marks.circle(b.x, b.y, r).stroke({ color: DANGER, width: 3 });
    for (let n = 0; n < 4; n += 1) { const c = Math.cos((n * TAU) / 4), s = Math.sin((n * TAU) / 4); this.#marks.moveTo(b.x + c * (r - 7), b.y + s * (r - 7)).lineTo(b.x + c * (r + 8), b.y + s * (r + 8)); }
    this.#marks.stroke({ color: DANGER, width: 3 });
    const left = Math.max(1, Math.ceil((due - tick) / DAY)), text = this.#warn(id, `Raid in ${left} ${left === 1 ? 'day' : 'days'}`);
    text.position.set(this.#within(b.x, text.width), b.y - r - 15);
  }
  #warn(id: number, says: string): Text {
    let text = this.#warnings.get(id);
    if (text === undefined) { text = words(15, 0xff9a88); this.#warnings.set(id, text); this.#labels.addChild(text); }
    text.text = says;
    return text;
  }
  /** Keeps words on the screen. */
  #within(x: number, wide: number): number { return Math.max(wide / 2 + 6, Math.min(this.#app.screen.width - wide / 2 - 6, x)); }

  #curve(way: Way, from: number, to: number): void {
    for (let n = 0; n <= 20; n += 1) { const p = on(way, mix(from, to, n / 20)); if (n === 0) this.#ways.moveTo(p.x, p.y); else this.#ways.lineTo(p.x, p.y); }
  }

  /** One ship, nose first, with a trail of light behind it. */
  #fly(id: number, name: Turning, { x, y }: Point, ahead: Point, scale: number, alpha: number, color: number, dt: number, size: number): void {
    let flown = this.#flown.get(id);
    if (flown === undefined) {
      const span = { scout: 1.15, freighter: 0.62, gunship: 0.6, blast: 1 }[name as string] ?? 0.85;
      flown = { turned: new Turned(this.#art, name, span * size * 1.24 * Math.max(0.85, this.#scale)), tail: [], since: 0 };
      this.#flown.set(id, flown);
      this.#air.addChild(flown.turned.view);
    }
    const { turned, tail } = flown;
    turned.pose(x, y, Math.atan2(ahead.y / FLAT, ahead.x), 1);
    turned.view.scale.set(scale);
    turned.view.alpha = alpha;
    flown.since += dt;
    if (flown.since > 0.09) { flown.since = 0; tail.push({ x, y }); if (tail.length > 16) tail.shift(); }
    tail.forEach((p, n) => { this.#ways.circle(p.x, p.y, 0.8 + (n / 16) * 1.9).fill({ color, alpha: (n / 16) * 0.55 * alpha }); });
  }

  /** Raiders who wait for a freighter: first on their way in, and then going round in circles. */
  #drawAmbush(state: GameState, part: number): void {
    const { ambush, routes } = state.belt, route = routes.find(({ id }) => id === ambush?.route), a = state.belt.map.find(({ id }) => id === route?.from), b = state.belt.map.find(({ id }) => id === route?.to);
    if (ambush === null || a === undefined || b === undefined) return;
    const now = state.tick + part, spot = on(wayOf(this.#at(a), this.#at(b)), 0.5), left = Math.max(1, Math.ceil((ambush.due - state.tick) / DAY)), here = now >= ambush.due, edge = spot.x > this.#app.screen.width / 2 ? this.#app.screen.width + 30 : -30;
    const way = wayOf({ x: edge, y: spot.y - 90 }, spot), gone = Math.min(1, (now - ambush.seen) / Math.max(1, ambush.due - ambush.seen)), beat = this.#still ? 0.6 : 0.5 + 0.5 * Math.sin(this.#time * 6);
    this.#marks.circle(spot.x, spot.y, 25 + beat * 3).stroke({ color: DANGER, width: 2.5, alpha: here ? 1 : 0.6 });
    if (!here) this.#dots(way, gone, 1, DANGER, 0.9, 2.2);
    for (let n = 0; n < 2; n += 1) {
      const turn = (this.#still ? 0 : now * 0.03) + n * Math.PI, along = Math.max(0, gone - n * 0.07);
      const p = here ? { x: spot.x + Math.cos(turn) * 17, y: spot.y + Math.sin(turn) * 13 } : on(way, along);
      this.#fly(-1 - n, 'raider', p, here ? { x: -Math.sin(turn), y: Math.cos(turn) * 0.76 } : forward(way, along), 1, 1, DANGER, 0, 0.42);
    }
    const text = this.#ambushText ??= words(14, 0xff9a88);
    if (text.parent === null) this.#labels.addChild(text);
    text.text = here ? 'Raiders waiting' : `Raiders in ${left} ${left === 1 ? 'day' : 'days'}`;
    text.position.set(this.#within(spot.x, text.width), spot.y - 38);
  }
  #ambushText: Text | null = null;

  /** The line under the finger, and what would go down it. */
  #drawPull({ pull }: MapLook): void {
    this.#says.visible = this.#more.visible = pull !== null;
    const from = this.#state?.belt.map.find(({ id }) => id === pull?.from), to = this.#state?.belt.map.find(({ id }) => id === pull?.to);
    if (this.#ambushText !== null) this.#ambushText.visible = this.#state?.belt.ambush != null;
    if (pull === null || from === undefined) return;
    const color = to === undefined ? 0x9db4ff : pull.able ? 0xffc877 : 0xff8b78, end = to === undefined ? { x: pull.finger.x, y: pull.finger.y - this.#pan } : this.#at(to), way = wayOf(this.#at(from), end);
    this.#curve(way, 0.08, 0.94); this.#ways.stroke({ color, width: 5, alpha: 0.22 });
    this.#dots(way, 0.08, 0.94, color, 1, 2.6);
    this.#marks.circle(end.x, end.y, to === undefined ? 12 : 40 * this.#scale).stroke({ color, width: 2.5 });
    this.#says.text = pull.says;
    this.#more.text = pull.more;
    this.#more.style.fill = color;
    // Above the rock and clear of the finger, or below it at the very top of the map.
    const x = this.#within(end.x, Math.max(this.#says.width, this.#more.width)), high = end.y - 40 * this.#scale - 26, y = high < this.#box.top - 14 - this.#pan ? end.y + 66 : high;
    this.#says.position.set(x, y);
    this.#more.position.set(x, y);
  }

  destroy(): void { this.#app.stage.removeChild(this.#view); this.#view.destroy({ children: true }); }
}
