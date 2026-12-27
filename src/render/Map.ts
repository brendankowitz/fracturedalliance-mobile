/** The belt from above: rocks, the ways between them, and whatever crosses the dark. It reads the game's state and never changes it. */
import { Container, Graphics, Sprite, Text, Texture, type Application } from 'pixi.js';
import { TAU, type Point } from '@game/board';
import type { BeltRock } from '@game/belt';
import { DAY } from '@game/content';
import type { Route } from '@game/freight';
import { endsOf, inSight, type Journey, type JourneyKind } from '@game/journeys';
import { CRAFT_HULLS, lookOf } from '@game/hulls';
import { MISSES, enginesOn, flightGoal, flightLeft, flightPlan, missesUs } from '@game/move';
import { STANDARD } from '@game/rules';
import { lanes } from '@game/shapes';
import { colonyAt, underAttack, type GameState, type Owner, type Side } from '@game/state';
import type { GameEvent } from '@game/systems';
import { seamArt, TURNING, type Art, type Turning } from './art';
import { Effects } from './Effects';
import { CARD, TALL_CARD, boxFor, boxOver, layWords, lurkAt, gapTo, offMap, onMap, scaleOf, sizeOf, SOLID, wordRoom, type Area, type Box, type Wish } from './mapLayout';
import { motion } from './motion';
import { mapArt, type MapArt } from './pictures';
import type { Scene } from './scene';
import { SHARDS, adrift } from './Shards';
import { Turned } from './Turned';

/** What the player holds over it: a rock that was tapped, and a line that is being pulled from one of ours. */
export interface MapLook {
  readonly rock: number | null;
  /** The rock of ours that a line was pulled from to get there, if one was. */
  readonly from: number | null;
  /** The player has said that it is the fleet that goes. */
  readonly fleet?: boolean;
  readonly pull: {
    readonly from: number;
    /** The rock the line has caught, or null while it hangs from the finger. */
    readonly to: number | null;
    readonly finger: Point;
    /** The empty place on the map that it hangs over, when our rock could go there. */
    readonly open: Point | null;
    readonly says: string;
    readonly more: string;
    readonly able: boolean;
  } | null;
  /** Where a flight of Anvil would go, while its card is open: a place, or beside a rock. */
  readonly spot: (Point & { readonly beside: number | null }) | null;
}

/** Whose is whose, by colour and by shape. */
export const SIDES: Readonly<Record<Side, number>> = { us: 0xffc877, kryll: 0xff6a52, hollum: 0x7ff0b4, grund: 0x8fb4ff, helion: 0xf4ead2 };
const DANGER = 0xff4a34, LANE = 0x7488b8, HIDDEN = 0x46557f;
/** A finger counts for the nearest rock, if it is as near as this. */
const REACH = 46;
const FONT = '"Chakra Petch", sans-serif';

/** What flies off: crates in the colours of the ores, bits of hull, and dust. */
const CRATES = [0x8a6ae0, 0xe0793a, 0x4fc78d, 0x8a6ae0, 0xc9cfdb, 0xe0793a, 0x8a6ae0, 0xc9cfdb], SCRAP = [0x9aa4ba, 0x5d6676, 0xc9cfdb, 0x9aa4ba, 0x5d6676, 0xc9cfdb], DUST = [0xb09a7a, 0x8a7860, 0xb09a7a, 0xd0bc98, 0x8a7860, 0xb09a7a];

const mix = (a: number, b: number, p: number): number => a + (b - a) * p;
const words = (size: number, fill: number): Text => new Text({ text: '', anchor: 0.5, style: { fontFamily: FONT, fontWeight: '700', fontSize: size, fill, stroke: { color: 0x05060d, width: 4, join: 'round' }, align: 'center' } });

/** A name that stands alone: "the Hold" is only written small inside a sentence. */
const alone = (name: string): string => name.charAt(0).toUpperCase() + name.slice(1);

/** The mark of an owner: a round lamp for us, a spike for the Chelk, a gem for the Hollum, a stone block for the Grund. */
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

const SHIPS: Readonly<Record<Exclude<JourneyKind, 'raid' | 'fleet'>, Turning>> = { scout: 'scout', settlers: 'freighter', freighter: 'freighter', missiles: 'blast', agent: 'scout' };
/** A fleet is drawn as the biggest ship in it. */
function shipOf(trip: Journey): Turning {
  if (trip.kind === 'fleet') return CRAFT_HULLS.filter((hull) => trip.load.hulls.includes(hull)).at(-1) ?? 'scout';
  if (trip.kind === 'raid') return trip.load.contempt === true ? 'contempt' : lookOf({ hull: 'raider', side: trip.side });
  return SHIPS[trip.kind];
}
/** What is coming, in a word. */
const coming = (trip: Journey): string => (trip.kind === 'missiles' ? 'Missiles' : trip.kind === 'raid' && trip.load.contempt === true ? 'Gunship' : 'Raid');
/** Ships whose engines burn orange. */
const WARM: readonly Turning[] = ['raider', 'odo', 'contempt', 'blast'];
const isThreat = ({ kind }: Journey): boolean => kind === 'raid' || kind === 'missiles';

interface Drawn {
  readonly view: Container; readonly body: Sprite; readonly light: Sprite; readonly name: Text; readonly query: Text; readonly seams: Container;
  /** The command centre of a rock that we have settled. */
  readonly home: Sprite;
  /** How far it has come out of the dark, from 0 to 1, how far that has been built, and how plain it is to see. */
  lit: number;
  built: number;
  plain: number;
  look: MapArt | null;
  size: number;
  /** Once somebody has broken it. */
  pieces: readonly Sprite[] | null;
}
/** The room that the picture of an ore takes beside a name. */
const ICON = 19;
/** The mines of one field, from its middle, and how big each is. */
const FIELD = [[0, 0, 6], [-15, -9, 4.6], [14, -11, 4.2], [-8, 14, 4.4], [15, 9, 5]] as const;

interface Flown { readonly turned: Turned; readonly jet: Sprite; readonly reach: number; readonly tail: Point[]; since: number }

export class BeltMap implements Scene<MapLook> {
  readonly #app: Application;
  readonly #art: Art;
  readonly #view = new Container();
  readonly #sky = new Sprite();
  readonly #concord = new Sprite();
  readonly #stars: readonly Graphics[] = [new Graphics(), new Graphics()];
  readonly #world = new Container();
  readonly #lanes = new Graphics();
  readonly #mines = new Graphics();
  readonly #ways = new Graphics();
  readonly #rocks = new Container();
  readonly #air = new Container();
  readonly #marks = new Graphics();
  readonly #labels = new Container();
  readonly #effects: Effects;
  readonly #pulled = new Container();
  readonly #says = words(15, 0xffffff);
  readonly #more = words(13, 0xffc877);
  readonly #drawn = new Map<number, Drawn>();
  readonly #flown = new Map<number, Flown>();
  readonly #warnings = new Map<number, Text>();
  #skyName = '';
  /** The whole room for the map, and the part it has now, which is less while a card lies over it. */
  #full: Box = { left: 0, top: 0, width: 1, height: 1 };
  #box: Box = this.#full;
  #edges = { top: 0, bottom: 0 };
  #reaching = false;
  /** Words that want a place in this picture, and what is to be put there. */
  #wishes: { readonly wish: Wish; readonly put: (at: Point) => void }[] = [];
  /** Rings of light, and bits and pieces that fly off. They have a clock of their own. */
  #rings: { readonly at: Point; readonly color: number; readonly wide: number; age: number }[] = [];
  #bits: { readonly at: Point; readonly turn: number; readonly far: number; readonly color: number; readonly size: number; age: number }[] = [];
  /** Where each word is now, so that it slides to a new place. */
  readonly #places = new WeakMap<object, Point>();
  #time = 0;
  /** How long until the lanes are drawn again. On a slow orbit they change all the time. */
  #laneWait = 0;
  #state: GameState | null = null;

  constructor(app: Application, art: Art) {
    this.#app = app;
    this.#art = art;
    this.#effects = new Effects(art);
    this.#ways.blendMode = this.#lanes.blendMode = 'add';
    this.#says.y = -9;
    this.#more.y = 10;
    this.#pulled.addChild(this.#says, this.#more);
    this.#concord.anchor.set(0.5);
    this.#concord.tint = 0x56648c;
    this.#concord.alpha = 0;
    art.later('map-concord').then((picture) => { if (!this.#concord.destroyed) { this.#concord.texture = picture; this.#concord.alpha = 0.2; } }, () => undefined);
    this.#world.addChild(this.#lanes, this.#mines, this.#ways, this.#rocks, this.#air, this.#effects.view, this.#marks, this.#labels, this.#pulled);
    this.#view.addChild(this.#sky, this.#concord, ...this.#stars, this.#world);
    app.stage.addChild(this.#view);
  }

  resize(top: number, bottom: number): void {
    const { width, height } = this.#app.screen;
    this.#edges = { top, bottom: height - bottom };
    this.#full = this.#box = boxFor(width, height, top, bottom);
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

  #at(at: Point): Point { return onMap(this.#box, at); }
  get #scale(): number { return scaleOf(this.#full); }

  /** The place on the map under a finger. */
  placeAt(at: Point): Point { return offMap(this.#box, at); }
  /** The rock under a finger, or the nearest one to it. */
  rockAt({ x, y }: Point, reach = REACH): number | null {
    const near = (this.#state?.belt.map ?? []).map((rock) => { const p = this.#at(rock); return { id: rock.id, far: Math.hypot(p.x - x, p.y - y) }; }).sort((a, b) => a.far - b.far)[0];
    return near === undefined || near.far > reach ? null : near.id;
  }

  /** A blow or a landing: a ring of light, and pieces of whatever it was. */
  #burst(at: Point, color: number, wide: number, bits: readonly number[]): void {
    this.#rings.push({ at, color, wide, age: 0 });
    // Pieces are for whoever likes things that move.
    if (!motion.calm) bits.forEach((piece, n) => { this.#bits.push({ at, turn: (n / bits.length) * TAU + Math.random() * 0.5, far: wide * (0.6 + Math.random() * 0.8), color: piece, size: 3 + Math.random() * 3, age: 0 }); });
  }
  events(state: GameState, _rock: number, events: readonly GameEvent[]): void {
    const spot = (id: number): Point | null => { const rock = state.belt.map.find((other) => other.id === id); return rock === undefined ? null : this.#at(rock); };
    const effects = this.#effects, routeOf = (id: number): Route | undefined => state.belt.routes.find((route) => route.id === id);
    for (const event of events) switch (event.type) {
      case 'robbed': {
        const route = routeOf(event.route), a = spot(route?.from ?? -1), b = spot(route?.to ?? -1);
        if (a === null || b === null) break;
        const p = this.#lurk(a, b);
        effects.boom(p.x, p.y, 15);
        this.#burst(p, DANGER, 62, CRATES);
        break;
      }
      case 'mined': {
        const p = this.#at(event.at);
        effects.boom(p.x, p.y, 15);
        this.#burst(p, 0xffa060, 56, event.crates > 0 ? CRATES : SCRAP);
        break;
      }
      case 'swept':
        for (const mine of event.mines) { const p = this.#at(mine); effects.boom(p.x, p.y, 15); effects.boom(p.x + 14, p.y - 10, 9); this.#burst(p, 0xffa060, 60, SCRAP); }
        break;
      case 'crushed': { const p = this.#at(event.at); effects.boom(p.x, p.y, 15); this.#burst(p, 0xffa060, 60, SCRAP); break; }
      case 'missedUs': { const p = this.#at(event.at); effects.sparks(p.x, p.y, 16, 60, 0xff8a70); this.#burst(p, SIDES[event.who], 70, []); break; }
      case 'arrived there': { const p = spot(0); if (p !== null) { effects.flash(p.x, p.y, 150, SIDES.us, 0.8); this.#burst(p, SIDES.us, 60, []); } break; }
      case 'delivered': {
        const p = spot(routeOf(event.route)?.to ?? -1);
        if (p !== null) effects.sparks(p.x, p.y, 10, 38, 0xffd98a);
        break;
      }
      case 'lit': case 'settled': case 'salvage': case 'claimed': case 'given up': case 'odd': {
        const p = spot(event.rock);
        if (p === null) break;
        if (event.type === 'lit') { effects.flash(p.x, p.y, 170, 0xbfe6ff, 0.9); this.#burst(p, 0xbfe6ff, 60, []); }
        else if (event.type === 'claimed') { effects.flash(p.x, p.y, 150, SIDES[event.who], 1); this.#burst(p, SIDES[event.who], 60, []); }
        else if (event.type === 'given up') { effects.boom(p.x, p.y, 18); this.#burst(p, DANGER, 66, SCRAP); }
        else if (event.type === 'settled') {
          effects.flash(p.x, p.y, 180, SIDES.us, 1.1);
          this.#burst(p, SIDES.us, 74, DUST);
          for (let n = 0; n < 6; n += 1) effects.puff(p.x + (n - 2.5) * 11, p.y + 10, 30, 1.5);
        } else effects.sparks(p.x, p.y, 14, 46, 0xffd98a);
        break;
      }
      default: break;
    }
  }
  #drawBursts(dt: number): void {
    for (const ring of this.#rings) { ring.age += dt; const p = Math.min(1, ring.age / 0.9); this.#marks.circle(ring.at.x, ring.at.y, ring.wide * (motion.calm ? 0.7 : 1 - (1 - p) ** 3)).stroke({ color: ring.color, width: 4 * (1 - p) + 0.5, alpha: 1 - p }); }
    this.#rings = this.#rings.filter(({ age }) => age < 0.9);
    for (const bit of this.#bits) {
      bit.age += dt;
      const p = Math.min(1, bit.age / 1.6), out = bit.far * (1 - (1 - p) ** 2), x = bit.at.x + Math.cos(bit.turn) * out, y = bit.at.y + Math.sin(bit.turn) * out * 0.8, spin = bit.turn + bit.age * 5, c = Math.cos(spin) * bit.size, t = Math.sin(spin) * bit.size;
      this.#marks.poly([x + c, y + t, x - t, y + c, x - c, y - t, x + t, y - c]).fill({ color: bit.color, alpha: Math.min(1, (1 - p) * 2) });
    }
    this.#bits = this.#bits.filter(({ age }) => age < 1.6);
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
    this.#wishes = [];
    for (const rock of state.belt.map) this.#drawRock(state, rock, look, dt);
    this.#drawJourneys(state, part, dt);
    this.#drawAmbush(state, part);
    this.#drawAims(state);
    this.#drawPlan(state, look);
    this.#drawPull(look);
    this.#drawBursts(dt);
    this.#layWords(state, look, dt);
    this.#effects.update(dt);
  }

  /** Makes room for the card, so that the rock in hand and the one it is reached from stay in sight. The sky follows more slowly, and drifts by itself. */
  #move(state: GameState, { rock, from, pull, spot }: MapLook, dt: number): void {
    // Under a finger that is pulling the map keeps still, or what it aims at would slide away. Near the top edge it comes down, to show the rest.
    this.#reaching = pull !== null && (this.#reaching || pull.finger.y < this.#edges.top + 34);
    const going = flightGoal(state), goal = pull !== null && !this.#reaching ? this.#box : boxOver(this.#full, rock === null && spot === null ? [] : [...state.belt.map.filter(({ id }) => id === rock || id === from), ...(spot !== null && spot.beside === null ? [spot] : []), ...(rock === 0 && going !== null ? [going] : [])], spot === null ? undefined : TALL_CARD), ease = motion.calm ? 1 : 1 - Math.exp(-dt * 9), { top, height: high } = this.#box;
    this.#box = Math.abs(goal.top - top) + Math.abs(goal.height - high) < 0.3 ? goal : { ...goal, top: mix(top, goal.top, ease), height: mix(high, goal.height, ease) };
    if (this.#box !== goal) this.#laneWait = 0;
    const lifted = this.#box.top - this.#full.top, drift = motion.calm ? 0 : this.#time, { width, height } = this.#app.screen;
    this.#sky.position.set(-width * 0.05 + Math.sin(drift * 0.03) * width * 0.045, -height * 0.05 + lifted * 0.12 + Math.cos(drift * 0.023) * height * 0.03);
    // What is left of Concord, far behind everything and half out of sight.
    this.#concord.width = width * 1.15;
    this.#concord.scale.y = this.#concord.scale.x;
    this.#concord.position.set(width * 0.12 + Math.sin(drift * 0.035) * 7, this.#full.top + this.#full.height * 0.62 + lifted * 0.18);
    this.#stars.forEach((pen, near) => { pen.position.set(Math.sin(drift * 0.05) * (near + 1) * 5, lifted * (0.25 + near * 0.25)); });
  }

  #layLanes(state: GameState, dt: number): void {
    this.#laneWait -= dt;
    if (this.#laneWait > 0) return;
    this.#laneWait = state.belt.shape === 'orbit' || state.burn.flight !== null ? 0.2 : 3;
    const pen = this.#lanes.clear();
    for (const [one, other] of lanes(state.belt.map)) {
      const a = this.#at(one), b = this.#at(other), long = Math.hypot(b.x - a.x, b.y - a.y), known = one.seen && other.seen;
      for (let d = 30; d < long - 30; d += 9) pen.circle(mix(a.x, b.x, d / long), mix(a.y, b.y, d / long), 1.2);
      pen.fill({ color: LANE, alpha: known ? 0.62 : 0.3 });
    }
  }

  /** Old mines: dark balls with spikes, and a small red light on each that comes and goes slowly. */
  #layMines({ belt: { mines } }: GameState, time: number): void {
    const pen = this.#mines.clear(), sway = motion.calm ? 0 : time;
    for (const mine of mines) {
      const p = this.#at(mine);
      for (const [n, [dx, dy, r]] of FIELD.entries()) {
        const x = p.x + dx, y = p.y + dy + Math.sin(sway * 0.8 + n * 2 + mine.x) * 1.5, lean = n * 0.4 + mine.y, blink = motion.calm ? 0.8 : Math.max(0, Math.sin(time * 1.6 + n * 1.9 + mine.x)) ** 3;
        for (let k = 0; k < 8; k += 1) {
          const turn = (k / 8) * TAU + lean, c = Math.cos(turn), t = Math.sin(turn), wide = r * 0.24;
          pen.poly([x + c * r * 0.8 - t * wide, y + t * r * 0.8 + c * wide, x + c * r * 1.6, y + t * r * 1.6, x + c * r * 0.8 + t * wide, y + t * r * 0.8 - c * wide]);
        }
        pen.fill(0x6b7488);
        pen.circle(x, y, r).fill(0x232836).stroke({ color: 0x8a94a8, width: 1.2 }).circle(x - r * 0.3, y - r * 0.35, r * 0.32).fill({ color: 0x9aa4ba, alpha: 0.5 });
        pen.circle(x + r * 0.15, y + r * 0.1, r * 0.95).fill({ color: DANGER, alpha: blink * 0.3 }).circle(x + r * 0.15, y + r * 0.1, r * 0.34).fill(blink > 0.35 ? 0xff5a40 : 0x6e1f18);
      }
    }
  }

  #make(rock: BeltRock): Drawn {
    const view = new Container(), light = new Sprite(this.#art.glow), body = new Sprite(), name = words(13, 0xf4ead2), query = words(22, 0x9db4ff), seams = new Container(), home = new Sprite(this.#art.still('command'));
    light.anchor.set(0.5);
    light.blendMode = 'add';
    query.text = '?';
    home.anchor.set(0.5, 0.72);
    home.scale.set(0);
    view.addChild(light, body, home, query);
    this.#rocks.addChild(view);
    this.#labels.addChild(name, seams);
    rock.rich.forEach((ore) => {
      const icon = new Sprite();
      icon.anchor.set(0.5);
      seams.addChild(icon);
      this.#art.later(`icon-${seamArt(ore)}`).then((picture) => { if (!icon.destroyed) { icon.texture = picture; icon.width = icon.height = 20; } }, () => undefined);
    });
    if (rock.look === 'map-anvil') body.anchor.set(0.5, 0.44); else body.anchor.set(0.5);
    const made: Drawn = { view, body, light, name, query, seams, home, look: null, size: 0, lit: rock.seen ? 1 : 0, built: rock.owner === 'us' ? 1 : 0, plain: 1, pieces: null };
    this.#drawn.set(rock.id, made);
    return made;
  }
  /** The picture of the rock, which is another one once somebody has settled there. */
  #picture(drawn: Drawn, look: MapArt): void {
    const { body } = drawn;
    drawn.look = look;
    drawn.size = sizeOf(look);
    this.#art.later(look).then((picture) => { if (!body.destroyed && drawn.look === look) { body.texture = picture; body.scale.set(drawn.size / picture.width); } }, () => undefined);
  }

  /** The four pieces of a broken rock, with its fire between them. They wait for the picture of the whole one. */
  #breakUp(drawn: Drawn): void {
    const { body, view, size } = drawn, small = size / 540, fire = new Sprite(this.#art.glow);
    if (body.texture === Texture.EMPTY) return;
    fire.anchor.set(0.5);
    fire.tint = 0xff5a18;
    fire.width = fire.height = size * 0.8;
    view.addChild(fire);
    body.visible = false;
    drawn.pieces = SHARDS.map(({ shape }) => {
      const piece = new Sprite(body.texture), mask = new Graphics().poly(shape.map(({ x, y }) => ({ x: x / body.scale.x * small, y: ((y - 65) / body.scale.x) * small }))).fill(0xffffff);
      piece.anchor.set(0.5);
      piece.scale.copyFrom(body.scale);
      piece.addChild(mask);
      piece.mask = mask;
      view.addChild(piece);
      return piece;
    });
  }

  #drawRock(state: GameState, rock: BeltRock, look: MapLook, dt: number): void {
    const drawn = this.#drawn.get(rock.id) ?? this.#make(rock), p = this.#at(rock), { owner } = rock, scale = this.#scale, held = look.rock === rock.id || look.from === rock.id || look.pull?.from === rock.id, faint = look.rock !== null && look.spot === null && !held, step = motion.calm ? 1 : dt * 4;
    drawn.lit = motion.calm ? Number(rock.seen) : Math.max(0, Math.min(1, drawn.lit + (rock.seen ? dt * 1.4 : -dt)));
    const wanted = mapArt(rock);
    if (drawn.look !== wanted && drawn.pieces === null) this.#picture(drawn, wanted);
    if (rock.broken && drawn.pieces === null) this.#breakUp(drawn);
    drawn.pieces?.forEach((piece, n) => { const { x, y, turn } = adrift(n, motion.calm ? 0 : this.#time, 1); piece.position.set(x * 0.16, y * 0.16); piece.rotation = turn * 3; });
    const { lit, view, body, light, name, query, seams, home } = drawn, shade = (dark: number, full: number): number => Math.round(mix(dark, full, lit));
    view.position.set(p.x, p.y);
    view.scale.set(scale);
    body.tint = (shade(0x3a, 0xff) << 16) | (shade(0x48, 0xff) << 8) | shade(0x78, 0xff);
    light.width = light.height = drawn.size * (owner === null ? 1.5 : 1.9);
    light.tint = owner === null ? (rock.seen ? 0x5a78b8 : HIDDEN) : SIDES[owner];
    light.alpha = owner === null ? 0.16 + 0.1 * lit : 0.36;
    // While a card is open, the other rocks stand back.
    drawn.plain += Math.max(-step, Math.min(step, (faint ? 0.3 : 1) - drawn.plain));
    view.alpha = drawn.plain;
    drawn.built = Math.max(0, Math.min(1, drawn.built + (owner === 'us' ? step * 0.4 : -step)));
    home.visible = rock.look !== 'map-anvil' && drawn.built > 0;
    home.width = 40 * (1 - (1 - drawn.built) ** 3);
    home.scale.y = home.scale.x;
    query.visible = lit < 0.5;
    if (rock.id === 0) this.#steer(state, drawn, dt);
    if (lit >= 0.5 && rock.find && !faint) this.#findMark(p.x + drawn.size * scale * 0.36, p.y - drawn.size * scale * 0.34);
    name.text = !rock.seen ? '' : rock.id === 0 && state.burn.flight !== null ? enginesOn(state) === 0 ? `${rock.name}, no engine` : `${rock.name}, ${Math.max(1, Math.ceil(flightLeft(state) / DAY))} d to go` : alone(rock.name);
    // A wreck looks like one. It says its name only when it is asked.
    name.visible = rock.seen && !faint && (held || rock.look !== 'map-wreck');
    seams.visible = lit > 0.9 && !faint;
    if (name.visible) {
      // The badge, the name and the ores stand in one line, which finds a place more easily than two.
      const ores = seams.visible ? seams.children.length * ICON : 0, lamp = owner === null ? 0 : 16, width = lamp + name.width + ores, clear = drawn.size * scale * 0.5 + 3;
      this.#wish(name, { near: p, clear, width, height: 18, first: 'below' }, ({ x, y }) => {
        const left = x - width / 2;
        name.position.set(left + lamp + name.width / 2, y);
        if (owner !== null) badge(this.#marks, owner, left + 7, y, 5.5);
        seams.children.forEach((icon, n) => { icon.position.set(left + lamp + name.width + (n + 0.5) * ICON, y); });
        // A name that had to go further away is tied to its rock.
        if (gapTo({ x, y, width, height: 18 }, p) > clear + 14) { const long = Math.hypot(x - p.x, y - p.y), out = drawn.size * scale * 0.42 / long, end = { x: Math.max(left, Math.min(left + width, p.x)), y: y + (p.y < y ? -10 : 10) }; this.#marks.moveTo(p.x + (x - p.x) * out, p.y + (y - p.y) * out).lineTo(end.x, end.y).stroke({ color: 0xc6cfe4, width: 1.2, alpha: 0.55 }); }
      });
    }

    const colony = colonyAt(state, rock.id), pulse = motion.calm ? 0.5 : 0.5 + 0.5 * Math.sin(this.#time * 6), r = drawn.size * scale * 0.52;
    if (owner === 'us' && colony !== undefined && underAttack(colony)) this.#marks.circle(p.x, p.y, r + 4 + pulse * 6).stroke({ color: DANGER, width: 3, alpha: 1 - pulse * 0.5 });
    if (look.rock === rock.id || look.pull?.from === rock.id) this.#marks.circle(p.x, p.y, r + 3).stroke({ color: 0xffffff, width: 2, alpha: 0.9 });
  }

  /** Turns Anvil so that its engines push from behind, and lights them while they burn. */
  #steer(state: GameState, { body, view, size }: Drawn, dt: number): void {
    const goal = flightGoal(state), [anvil] = state.belt.map, here = anvil === undefined ? null : this.#at(anvil), to = goal === null ? null : this.#at(goal), engines = enginesOn(state);
    const turn = here === null || to === null ? 0 : Math.atan2(to.y - here.y, to.x - here.x) + Math.PI / 2, off = Math.atan2(Math.sin(turn - body.rotation), Math.cos(turn - body.rotation));
    body.rotation += off * (motion.calm ? 1 : 1 - Math.exp(-dt * 2.2));
    const lit = to !== null && engines > 0;
    if (this.#flames.length === 0 && lit) for (let n = 0; n < 3; n += 1) {
      const flame = new Sprite(this.#art.flame[0]);
      flame.anchor.set(0.5, 0.04);
      flame.blendMode = 'add';
      view.addChildAt(flame, 1);
      this.#flames.push(flame);
    }
    this.#flames.forEach((flame, n) => {
      const across = [0, -0.2, 0.2][n] ?? 0, x = across * size, y = size * (n === 0 ? 0.4 : 0.33), c = Math.cos(body.rotation), s = Math.sin(body.rotation);
      flame.visible = lit && n < engines;
      flame.position.set(x * c - y * s, x * s + y * c);
      flame.rotation = body.rotation;
      flame.texture = this.#art.flame[Math.floor(this.#time * 16 + n * 3) % 8] ?? flame.texture;
      flame.width = 13;
      flame.height = 42 + (motion.calm ? 0 : 5 * Math.sin(this.#time * 19 + n));
    });
    if (here === null || to === null) return;
    // The way that is left, and a ring where it ends.
    this.#course(here, to, SIDES.us, 1);
  }
  #course(a: Point, b: Point, color: number, alpha: number): void {
    const long = Math.hypot(b.x - a.x, b.y - a.y), run = motion.calm ? 0 : (this.#time * 1.2) % 1;
    for (let d = 40 * this.#scale + run * 12; d < long - 22 * this.#scale; d += 12) this.#ways.circle(mix(a.x, b.x, d / long), mix(a.y, b.y, d / long), 2.2);
    this.#ways.fill({ color, alpha });
    this.#marks.circle(b.x, b.y, 24 * this.#scale).stroke({ color, width: 2, alpha });
  }
  /** A flight that is being thought about: the way there, where the ember would run out, and how far away raiders would still find us. */
  #drawPlan(state: GameState, { spot, pull }: MapLook): void {
    const to = spot ?? pull?.open ?? null, [anvil] = state.belt.map;
    if (to === null || anvil === undefined) return;
    const plan = flightPlan(state, to, spot?.beside ?? null), a = this.#at(anvil), b = this.#at(plan.at), end = this.#at(plan.ends), fine = plan.trouble === null;
    this.#course(a, b, !fine ? 0xff8b78 : 0xffc877, plan.lasts < plan.days ? 0.4 : 1);
    if (fine && plan.lasts < plan.days) {
      this.#course(a, end, 0xffc877, 1);
      this.#marks.moveTo(end.x - 7, end.y - 7).lineTo(end.x + 7, end.y + 7).moveTo(end.x + 7, end.y - 7).lineTo(end.x - 7, end.y + 7).stroke({ color: 0xffb347, width: 3, cap: 'round' });
    }
  }
  /** Raiders fly to where Anvil lay. Within the ring they still find us. */
  #drawAims(state: GameState): void {
    if (enginesOn(state) === 0) return;
    for (const aim of state.burn.aims) {
      const p = this.#at(aim), edge = this.#at({ x: aim.x + MISSES, y: aim.y }), wide = edge.x - p.x, high = this.#at({ x: aim.x, y: aim.y + MISSES }).y - p.y, safe = missesUs(state, aim.id);
      for (let n = 0; n < 40; n += 1) { const turn = (n / 40) * TAU + (motion.calm ? 0 : this.#time * 0.06); this.#marks.circle(p.x + Math.cos(turn) * wide, p.y + Math.sin(turn) * high, 1.6); }
      this.#marks.fill({ color: safe ? 0x8ff0b0 : 0xff9a88, alpha: 0.9 });
    }
  }

  /** Something strange waits there: a gold lamp with a star in it, which nobody can take for a rock that nobody has seen. */
  #findMark(x: number, y: number): void {
    const r = 9 + (motion.calm ? 0 : Math.sin(this.#time * 2.5) * 0.8);
    this.#marks.circle(x, y, r + 4).fill({ color: SIDES.us, alpha: 0.25 }).circle(x, y, r).fill(SIDES.us).stroke({ color: 0x05060d, width: 2 }).star(x, y, 4, r * 0.72, r * 0.26).fill(0x3a2008);
  }

  #wish(who: object, wish: Wish, put: (at: Point) => void): void { this.#wishes.push({ wish, put: (at) => { put(this.#slide(who, at)); } }); }
  #ease = 1;
  #slide(who: object, to: Point): Point {
    const was = this.#places.get(who) ?? to, now = { x: mix(was.x, to.x, this.#ease), y: mix(was.y, to.y, this.#ease) };
    this.#places.set(who, now);
    return now;
  }
  /** Every word in this picture gets its place at once: what the finger does first, then warnings, then names. */
  #layWords({ belt: { map, mines } }: GameState, { rock: held, spot }: MapLook, dt: number): void {
    this.#ease = motion.calm ? 1 : 1 - Math.exp(-dt * 12);
    const rocks = map.map((rock): Area => { const wide = sizeOf(mapArt(rock)) * this.#scale * SOLID; return { ...this.#at(rock), width: wide, height: wide }; });
    // Names keep off the mines too: a red light under a word is easily missed.
    for (const mine of mines) rocks.push({ ...this.#at(mine), width: 46, height: 42 });
    const order = [...this.#wishes].sort((a, b) => Number(a.wish.first === 'below') - Number(b.wish.first === 'below'));
    layWords(order.map(({ wish }) => wish), rocks, wordRoom(this.#app.screen.width, this.#edges, spot !== null ? TALL_CARD : held !== null ? CARD : 0)).forEach((at, n) => { order[n]?.put(at); });
  }

  /** Dots along a curve from one part of it to another. They run forward, when anything may move. */
  #dots(way: Way, from: number, to: number, color: number, alpha: number, size = 1.6): void {
    const long = Math.hypot(way.b.x - way.a.x, way.b.y - way.a.y), step = 9 / Math.max(20, long), run = motion.calm ? 0 : (this.#time * 0.9) % 1;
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
  #threat(state: GameState, trip: Journey, way: Way, gone: number): void {
    const { tick } = state, { id, due } = trip;
    const run = motion.calm ? 0.5 : (this.#time * 0.5) % 1, beat = motion.calm ? 0.6 : 0.5 + 0.5 * Math.sin(this.#time * 7), { b } = way;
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
    const left = Math.max(1, Math.ceil((due - tick) / DAY)), text = this.#warn(id, missesUs(state, id) ? `${trip.kind === 'raid' && trip.load.contempt === true ? 'It' : 'They'} will miss us` : `${coming(trip)} in ${left} ${left === 1 ? 'day' : 'days'}`);
    this.#wish(text, { near: b, clear: 50 * this.#scale, width: text.width, height: 19, first: 'above' }, ({ x, y }) => { text.position.set(x, y); });
  }
  #warn(id: number, says: string): Text {
    let text = this.#warnings.get(id);
    if (text === undefined) { text = words(15, 0xff9a88); this.#warnings.set(id, text); this.#labels.addChild(text); }
    text.text = says;
    return text;
  }

  #curve(way: Way, from: number, to: number): void {
    for (let n = 0; n <= 20; n += 1) { const p = on(way, mix(from, to, n / 20)); if (n === 0) this.#ways.moveTo(p.x, p.y); else this.#ways.lineTo(p.x, p.y); }
  }

  /** One ship, nose first, with a trail of light behind it. */
  #fly(id: number, name: Turning, { x, y }: Point, ahead: Point, scale: number, alpha: number, color: number, dt: number, size: number): void {
    let flown = this.#flown.get(id);
    if (flown === undefined) {
      const span = ({ scout: 1.15, freighter: 0.62, blast: 1, bastion: 0.6, contempt: 0.55 }[name as string] ?? 0.85) * size * 1.24 * Math.max(0.85, this.#scale), turned = new Turned(this.#art, name, span), jet = new Sprite(this.#art.glow), wide = TURNING[name].width * span;
      jet.anchor.set(0.5);
      jet.blendMode = 'add';
      jet.tint = WARM.includes(name) ? 0xff8a3a : 0x9fd8ff;
      jet.width = jet.height = wide * 0.42;
      turned.view.addChildAt(jet, 0);
      flown = { turned, jet, reach: wide * 0.33, tail: [], since: 0 };
      this.#flown.set(id, flown);
      this.#air.addChild(flown.turned.view);
    }
    const { turned, jet, reach, tail } = flown, turn = Math.atan2(ahead.y, ahead.x);
    turned.point(x, y, turn);
    // The jet is always behind, whichever way the nose is.
    jet.position.set(-Math.cos(turn) * reach, -Math.sin(turn) * reach);
    jet.alpha = 0.65 + Math.random() * 0.35;
    turned.view.scale.set(scale);
    turned.view.alpha = alpha;
    flown.since += dt;
    if (flown.since > 0.09) { flown.since = 0; tail.push(offMap(this.#box, { x, y })); if (tail.length > 16) tail.shift(); }
    tail.forEach((was, n) => { const p = this.#at(was); this.#ways.circle(p.x, p.y, 0.8 + (n / 16) * 1.9).fill({ color, alpha: (n / 16) * 0.55 * alpha }); });
  }

  /** Raiders who wait for a freighter: first on their way in, and then going round in circles. */
  #drawAmbush(state: GameState, part: number): void {
    const { ambush, routes } = state.belt, route = routes.find(({ id }) => id === ambush?.route), a = state.belt.map.find(({ id }) => id === route?.from), b = state.belt.map.find(({ id }) => id === route?.to);
    if (ambush === null || a === undefined || b === undefined) return;
    const now = state.tick + part, spot = this.#lurk(this.#at(a), this.#at(b)), left = Math.max(1, Math.ceil((ambush.due - state.tick) / DAY)), here = now >= ambush.due, edge = spot.x > this.#app.screen.width / 2 ? this.#app.screen.width + 30 : -30;
    const way = wayOf({ x: edge, y: spot.y - 90 }, spot), gone = Math.min(1, (now - ambush.seen) / Math.max(1, ambush.due - ambush.seen)), beat = motion.calm ? 0.6 : 0.5 + 0.5 * Math.sin(this.#time * 6);
    this.#marks.circle(spot.x, spot.y, 25 + beat * 3).stroke({ color: DANGER, width: 2.5, alpha: here ? 1 : 0.6 });
    if (!here) this.#dots(way, gone, 1, DANGER, 0.9, 2.2);
    for (let n = 0; n < 2; n += 1) {
      const turn = (motion.calm ? 0 : now * 0.03) + n * Math.PI, along = Math.max(0, gone - n * 0.07);
      const p = here ? { x: spot.x + Math.cos(turn) * 17, y: spot.y + Math.sin(turn) * 13 } : on(way, along);
      this.#fly(-1 - n, 'raider', p, here ? { x: -Math.sin(turn), y: Math.cos(turn) * 0.76 } : forward(way, along), 1, 1, DANGER, 0, 0.42);
    }
    const text = this.#ambushText ??= words(14, 0xff9a88);
    if (text.parent === null) this.#labels.addChild(text);
    text.text = here ? 'Raiders waiting' : `Raiders in ${left} ${left === 1 ? 'day' : 'days'}`;
    this.#wish(text, { near: spot, clear: 30, width: text.width, height: 18, first: 'above' }, ({ x, y }) => { text.position.set(x, y); });
  }
  /** Clear of the sights that a raid puts on either rock. */
  #lurk(a: Point, b: Point): Point { return lurkAt(on(wayOf(a, b), 0.5), a, b, 48 * this.#scale + 26); }
  #ambushText: Text | null = null;
  readonly #flames: Sprite[] = [];

  /** The line under the finger, and what would go down it. */
  #drawPull({ pull }: MapLook): void {
    this.#pulled.visible = pull !== null;
    const from = this.#state?.belt.map.find(({ id }) => id === pull?.from), to = this.#state?.belt.map.find(({ id }) => id === pull?.to);
    if (this.#ambushText !== null) this.#ambushText.visible = this.#state?.belt.ambush != null;
    if (pull === null || from === undefined) return;
    // A flight of the rock itself is drawn as one, and only its words are missing.
    const color = to === undefined && pull.open === null ? 0x9db4ff : pull.able ? 0xffc877 : 0xff8b78, end = to === undefined ? pull.finger : this.#at(to), way = wayOf(this.#at(from), end);
    if (pull.open === null) {
      this.#curve(way, 0.08, 0.94); this.#ways.stroke({ color, width: 5, alpha: 0.22 });
      this.#dots(way, 0.08, 0.94, color, 1, 2.6);
      this.#marks.circle(end.x, end.y, to === undefined ? 12 : 40 * this.#scale).stroke({ color, width: 2.5 });
    }
    this.#says.text = pull.says;
    this.#more.text = pull.more;
    this.#more.style.fill = color;
    // Above the rock, clear of the finger.
    this.#wish(this.#pulled, { near: end, clear: 42 * this.#scale, width: Math.max(this.#says.width, this.#more.width), height: 38, first: 'above' }, ({ x, y }) => { this.#pulled.position.set(x, y); });
  }

  destroy(): void { this.#app.stage.removeChild(this.#view); this.#view.destroy({ children: true }); }
}
