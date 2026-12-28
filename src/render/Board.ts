/** Draws the rock and everything on and above it. It reads the game's state and never changes it. */
import { Application, Container, Graphics, Sprite } from 'pixi.js';
import { CELLS, COMMAND_CELL, CRATERS, FLAT, cellAt, ground, type Point } from '@game/board';
import { greatShield, type Warhead } from '@game/barrage';
import { beltRock } from '@game/belt';
import { effectHere, isIdle, openTo } from '@game/colony';
import { BUILD_TICKS, TICKS_PER_SECOND, type Kind } from '@game/content';
import { markOn } from '@game/glue';
import { besideHarbour } from '@game/harbour';
import { isOwned } from '@game/owned';
import { isPatches } from '@game/patches';
import { placeOf, wayBetween, type Piece } from '@game/pieces';
import { inPicture, isWar, targetsOver } from '@game/raid';
import { colonyAt, finished, type Building, type Colony, type GameState } from '@game/state';
import { areBurning, enginesHere, isTide, openBells } from '@game/tide';
import { hauler } from '@game/trade';
import type { GameEvent } from '@game/systems';
import { isLate, place, seamArt, sizeOf, type Art, type Turning } from './art';
import { Bells, firesOf } from './Bells';
import { isCanteen, Kitchen } from './canteen';
import { Effects } from './Effects';
import { gunOf, headOf, muzzlesOf, pointHead, type Gun } from './guns';
import { Lights } from './Lights';
import { Missiles } from './Missiles';
import { Empty } from './Empty';
import { Neighbours } from './Neighbours';
import { Leaving } from './Leaving';
import { isHarbour, landOf } from './Rock';
import { Shards } from './Shards';
import { motion } from './motion';
import { newSearch, search, type Search } from './searching';
import { Callers } from './Callers';
import { Comings } from './Comings';
import { Parting } from './Parting';
import { DOCK, flybyPose, gunshipPose, hallsLight, haulerPose, MOORING, odoPose, type Berth, type Pose } from './paths';
import { skyOf } from './pictures';
import { Tide } from './Tide';
import type { Scene } from './scene';
import { drawShots, tintOf } from './shots';
import { CLOSER, Ships } from './Ships';
import { Turned } from './Turned';
import { dim, DUSK, Gloom, isDark } from './gloom';
import { Beside } from './joining/Beside';
import { BESIDE, Harbour, harbourOf, NIGHT } from './joining/Harbour';
import { fitAll, rockAt } from './joining/pieces';

export interface Look {
  /** The building being placed, and where. */
  readonly kind: Kind | null;
  readonly cell: number | null;
  /** Only behind the title. */
  readonly title?: TitleLook;
  /** Seconds since Odo's boat has cast off for the last time. */
  readonly parting?: number;
  /** It was built a moment ago and only stayed in hand. */
  readonly again?: true;
  /** From so far back that all the rocks that lie together are on the screen. */
  readonly all?: true;
}
/** Somebody who passes behind the rock, always at the same size. It is only a picture, and not in the game. */
export interface Passer extends Pose { readonly look: Turning; readonly size: number }
/** `wide` keeps the view back, as in a battle. The `hauler` keeps the hours of the show, and not those of the game. `dusk` goes from 0, by day, to 1. */
export interface TitleLook { readonly wide: boolean; readonly hauler: Berth | null; readonly passers: readonly Passer[]; readonly dusk: number }
export type Tapped = { readonly type: 'cell'; readonly cell: number } | { readonly type: 'ship'; readonly ship: number } | { readonly type: 'away' };

const WIDE = 390;
/** What must stay in sight above the middle of the rock, for the hauler, and below it, for the nearest cell. */
const OVERHEAD = 246, BELOW = 118;
/** How far the rock moves up while it flies, when no hauler comes: then the fire under it can be seen. */
const LIFT = 80;
/** The same while a strike is being aimed: the rock and nothing else, as large as it goes. */
const AIMING = 122;
/** Seconds a place goes on burning after a warhead, and how long its scorch can be seen. */
const BURNS = 6, SCORCHED = 12;
/** The same during a battle, which needs more sky, and how much of the way the view moves there in a second. */
const BATTLE = 322, ZOOM = 1.6;
/** The same between one rock and all that lie together. */
const CLOSES = 1.25;

/** Where somebody lives or works there is light in the windows, this high above the ground. */
const WINDOWS: Partial<Readonly<Record<Kind, number>>> = { command: 22, habitat: 26, life: 16, refinery: 18, vault: 12, water: 16 };
interface Ash { readonly x: number; readonly y: number; readonly size: number; readonly mark: Sprite; age: number; smoke: number; burst: number }
/** A star from far away, with rays, and windows if you look twice. */
const HALLS = [
  { x: 0, y: 0, wide: 84, high: 84, tint: 0xa8632a }, { x: 0, y: 0, wide: 92, high: 9, tint: 0xffc988 }, { x: 0, y: 0, wide: 9, high: 74, tint: 0xffc988 },
  { x: 0, y: 0, wide: 24, high: 24, tint: 0xfff0d0 }, { x: -9, y: 5, wide: 9, high: 9, tint: 0xffd08a }, { x: 10, y: 4, wide: 8, high: 8, tint: 0xffd08a },
] as const;
/** Where the cloth of the caretakers' flag hangs, from the middle of its building's square, with a little to spare for a finger. */
const CLOTH = { x: -8, y: -30, half: { x: 23, y: 15 } } as const;
interface Stood { readonly view: Container; readonly body: Sprite; readonly gun: Gun | undefined; readonly head: Sprite | null; readonly scaffold: Sprite; readonly mask: Graphics; readonly mark: Graphics; readonly deep: Sprite; readonly kitchen: Kitchen | null; recoil: number; smoke: number; readonly search: Search; tag: { readonly is: 'flag' | 'glue'; readonly sprite: Sprite } | null }

/** One rock from above, and the sky over it. */
export class Board implements Scene<Look> {
  readonly #app: Application;
  readonly #art: Art;
  readonly #sky: Sprite;
  readonly #tide: Tide;
  readonly #world = new Container();
  readonly #tiles = new Graphics();
  readonly #things = new Container({ sortableChildren: true });
  readonly #effects: Effects;
  readonly #ships: Ships;
  readonly #missiles: Missiles;
  /** Lights under the ships, such as their flames, and over them, such as rounds. */
  readonly #below: Lights;
  readonly #above: Lights;
  /** For whatever another scene draws on the ground. */
  readonly over = new Container();
  readonly #rock: Sprite;
  readonly #craters = new Container();
  /** The pieces of a broken rock, and whatever stands on them. */
  #shards: Shards | null = null;
  readonly #bells: Bells;
  readonly #seams = new Map<number, Sprite>();
  readonly #stood = new Map<number, Stood>();
  readonly #fires = new Map<number, Sprite>();
  /** The hauler, and the one that it was a moment ago, which fades out. */
  readonly #haulers: readonly Turned[];
  readonly #comings = new Comings();
  readonly #leaving: Leaving;
  /** The tick that was last drawn, with its part. */
  #drawn = 0;
  readonly #beam = new Graphics();
  readonly #visitor: Turned;
  /** Whoever comes to see us and does not fight. */
  readonly #guests = new Container();
  /** The ship of whoever runs the harbour, where he deals with whoever is on the rock. */
  #odo: Turned | null = null;
  #parting: Parting | null = null;
  readonly #callers: Callers;
  #neighbours: Neighbours | null = null;
  #empty: Empty | null = null;
  /** Whoever passes behind the rock, behind the title, and their flames. */
  readonly #far = new Container();
  readonly #flames: Lights;
  readonly #passers = new Map<Turning, Turned>();
  /** Somewhere behind all that, the Elder's halls. */
  readonly #halls = new Container();
  readonly #ghost: Sprite;
  /** Where warheads have just come down. */
  #ashes: Ash[] = [];
  /** The great shield of the Annex, and how brightly it was struck. */
  readonly #dome: Sprite;
  #struck = 0;
  /** Whether to come as close as possible, for a finger that has to tell one building from the next. */
  near = false;
  #in = 0;
  /** Which rock of which game is laid out. */
  #laid = '';
  #look = '';
  #time = 0;
  #flashed = false;
  /** Nothing has been drawn on this rock yet. */
  #fresh = true;
  #shake = 0;
  #middle = 0;
  /** What each picture was last asked to show. One that is still on its way may come after the player has picked something else. */
  readonly #faces = new WeakMap<Sprite, string>();
  /** From 0 to 1 as the rock gets under way. */
  #away = 0;
  /** Dust that falls behind while we fly. */
  readonly #dust = new Graphics();
  #room = { top: 0, bottom: 0 };
  /** The rocks that are one place with this one, how far the view still has to go from there to here, and how far back it is, from 0 to 1. */
  #beside: Beside | null = null;
  #pieces: readonly Piece[] = [];
  /** Whether the harbour lies beside us, and the harbour itself while we look at it from above. */
  #atHarbour = false;
  #harbour: Harbour | null = null;
  /** Where the one on the screen lies among them. Null for a rock by itself. */
  #here: Point | null = null;
  #shown: number | null = null;
  #pan: Point = { x: 0, y: 0 };
  #all = 0;
  #aside = 0;
  /** How dark it is where nobody lives. */
  #gloom = new Gloom(false);
  /** From the usual view, at 0, to that of a battle, at 1. */
  #up = 0;

  constructor(app: Application, art: Art) {
    this.#app = app;
    this.#art = art;
    this.#sky = new Sprite(art.still('sky-home'));
    this.#tide = new Tide(art);
    this.#effects = new Effects(art);
    this.#bells = new Bells(art);
    this.#ships = new Ships(art, this.#effects);
    this.#missiles = new Missiles(art, this.#effects);
    this.#below = new Lights(art.glow);
    this.#above = new Lights(art.glow);
    this.#flames = new Lights(art.glow);
    for (const { x, y, wide, high, tint } of HALLS) {
      const light = new Sprite(art.glow);
      light.anchor.set(0.5);
      light.blendMode = 'add';
      light.tint = tint;
      light.position.set(x, y);
      light.width = wide;
      light.height = high;
      this.#halls.addChild(light);
    }
    this.#halls.position.set(-150, -224);
    this.#far.addChild(this.#halls, this.#flames.view);
    this.#haulers = [new Turned(art, 'docking'), new Turned(art, 'docking')];
    this.#visitor = new Turned(art, 'gunship');
    this.#callers = new Callers(art);
    this.#guests.addChild(this.#callers.view);
    this.#ghost = new Sprite();
    this.#ghost.visible = false;
    this.#beam.blendMode = 'add';
    this.#dome = new Sprite(art.bubble);
    this.#dome.anchor.set(0.5);
    this.#dome.blendMode = 'add';
    this.#dome.tint = 0xb06cff;
    this.#dome.position.set(0, -34);
    this.#dome.width = 440;
    this.#dome.height = 330;
    this.#rock = place(new Sprite(art.still('home')), 'home');
    this.#world.addChild(
      this.#far, this.#rock, this.#bells.view, this.#craters, this.#tiles, this.#beam, this.#things, this.#missiles.marks, this.#dome, this.over, this.#ships.shadows, this.#below.view, ...this.#haulers.map(({ view }) => view),
      this.#ships.view, this.#missiles.view, this.#guests, this.#effects.view, this.#above.view,
    );
    this.#leaving = new Leaving(art);
    this.#guests.addChild(this.#visitor.view, this.#leaving.view);
    app.stage.addChild(this.#sky, this.#tide.view, this.#dust, this.#world);
    this.resize(0, 0);
  }

  /** Fits the rock into what the panels above and below leave free. */
  resize(top: number, bottom: number): void {
    this.#room = { top, bottom };
    const { width, height } = this.#app.screen, free = height - top - bottom, ease = this.#up * this.#up * (3 - 2 * this.#up), close = this.#in * this.#in * (3 - 2 * this.#in), overhead = OVERHEAD + (BATTLE - OVERHEAD) * ease + (AIMING - OVERHEAD) * close * (1 - ease);
    const scale = Math.min(width / WIDE, Math.max(0.6 - 0.08 * ease, free / (overhead + BELOW)));
    const middle = top + Math.min(Math.max(free / 2, overhead * scale), free - BELOW * scale * (1 - 0.3 * ease)), here = this.#here;
    // From here to all of them, and back.
    const p = here === null ? 0 : this.#all * this.#all * (3 - 2 * this.#all), fit = fitAll([...this.#pieces.map(({ at }) => at), ...(this.#atHarbour ? [BESIDE] : [])], width, height, top, bottom), mix = (from: number, to: number): number => from + (to - from) * p;
    // What we look at while Odo leaves comes to the upper middle of what is free.
    const { x, y, near } = motion.calm || this.#parting === null ? { x: 0, y: 0, near: 0 } : this.#parting.look, size = mix(scale, fit.scale) * (1 + near * 0.9);
    this.#world.scale.set(size);
    this.#aside = (here === null ? 0 : mix(0, fit.x + here.x * fit.scale - width / 2)) - x * size * near;
    this.#world.x = width / 2 + this.#aside;
    this.#middle = here === null ? middle : mix(middle, fit.y + here.y * fit.scale);
    this.#middle += (top + free * 0.42 - y * size - this.#middle) * near;
    this.#world.y = this.#middle;
  }

  /** From pixels of the canvas to the picture of the rock, wherever that is just now: it rises for a flight, shakes, and leans in the great tide. */
  place({ x, y }: Point): Point {
    const { scale, rotation } = this.#world, dx = (x - this.#world.x) / scale.x, dy = (y - this.#world.y) / scale.y, c = Math.cos(rotation), s = Math.sin(rotation);
    return { x: dx * c + dy * s, y: dy * c - dx * s };
  }

  /** Which of the rocks that lie together a finger means, when all of them are on the screen. */
  rockAt(x: number, y: number): number {
    const p = this.place({ x, y }), here = this.#here ?? { x: 0, y: 0 };
    return rockAt(this.#pieces, { x: p.x + here.x, y: p.y + here.y });
  }

  /** The closing ship of a recall is as easy to hit as it is big. */
  /** `open` is the ground that what is in hand can stand on. It answers before a flag that hangs over it. */
  tap(x: number, y: number, colony: Colony, closer: number | null = null, open: readonly number[] = []): Tapped {
    const p = this.place({ x, y });
    const ship = targetsOver(colony, 'us').map((s) => ({ s, at: inPicture(s, s.high) }))
      .find(({ s, at }) => (at.x - p.x) ** 2 + (at.y - p.y) ** 2 < (s.id === closer ? 32 * CLOSER : 32) ** 2);
    if (ship !== undefined) return { type: 'ship', ship: ship.s.id };
    // A little below the finger's point, because buildings stand up from their cell.
    const low = { x: p.x, y: p.y + 5 }, off = (n: number): number => { const at = this.#spot(n); return Math.max(Math.abs(at.x - low.x), Math.abs(at.y - low.y) / FLAT); };
    const cell = this.#shards === null ? cellAt(low.x, low.y) : Array.from({ length: CELLS }, (_, n) => n).filter((n) => off(n) < 30).sort((a, b) => off(a) - off(b))[0] ?? null;
    const at = cell !== null && open.includes(cell) ? cell : this.#flagAt(p, colony) ?? cell;
    return at === null ? { type: 'away' } : { type: 'cell', cell: at };
  }

  /** The building whose flag was touched. The cloth hangs in front of the square behind it, which would answer otherwise. Of two, the one in front. */
  #flagAt({ x, y }: Point, { buildings }: Colony): number | null {
    const hit = buildings.filter(({ id }) => {
      const stood = this.#stood.get(id);
      if (stood?.tag?.is !== 'flag') return false;
      const { x: fx, y: fy } = stood.view.position;
      return Math.abs(x - fx - CLOTH.x) <= CLOTH.half.x && Math.abs(y - fy - CLOTH.y) <= CLOTH.half.y;
    });
    return hit.sort((a, b) => this.#spot(b.cell).y - this.#spot(a.cell).y)[0]?.cell ?? null;
  }

  events(state: GameState, rock: number, events: readonly GameEvent[]): void {
    const colony = colonyAt(state, rock);
    if (colony === undefined) return;
    for (const event of events) {
      if (!('rock' in event) || event.rock !== rock) continue;
      switch (event.type) {
        case 'placed': case 'scrapped': case 'packedUp': { const p = this.#top(event.cell); this.#effects.puff(p.x, p.y + 10, 46, 0.9); break; }
        case 'built': case 'repaired': { const p = this.#top(event.cell); this.#effects.sparks(p.x, p.y, 10, 34, 0x8fe8ff); this.#effects.flash(p.x, p.y, 90, 0x8fe8ff, 0.3); break; }
        case 'drilled': { const p = this.#top(event.cell); this.#effects.boom(p.x, p.y + 12, 26); this.#effects.puff(p.x, p.y + 14, 60, 1.5); this.#shake = 0.4; break; }
        case 'dug': { const p = this.#top(event.cell); this.#effects.sparks(p.x, p.y + 12, 4, 20, 0xffd98a); break; }
        case 'sold': {
          const vaults = colony.buildings.filter((b) => b.kind === 'vault' || b.kind === 'command'), store = vaults[state.shipped % vaults.length];
          const from = this.#top(store?.cell ?? 14);
          const to = hauler(state).docked ? { x: DOCK.x - 14 + (state.shipped % 4) * 10, y: DOCK.y + 6 } : MOORING;
          this.#effects.crate(this.#art.still(seamArt(event.ore)), from, to);
          break;
        }
        case 'plansLanded': {
          const to = this.#top(COMMAND_CELL);
          this.#art.later('icon-plans').then((crate) => { if (!this.#sky.destroyed) this.#effects.crate(crate, { x: DOCK.x, y: DOCK.y + 14 }, to, 2.2); }, () => undefined);
          break;
        }
        case 'boughtOre': case 'salvaged': {
          const from = event.type === 'salvaged' ? event.at : MOORING, vault = colony.buildings.find((b) => b.kind === 'vault' || b.kind === 'command');
          this.#effects.crate(this.#art.still(seamArt(event.ore)), from, this.#top(vault?.cell ?? 14));
          break;
        }
        // What a ship has left for us is somewhere on the rock, so that is where to look.
        case 'shipsLeft': for (const { help } of event.news) if (help !== undefined && 'cell' in help) { const p = this.#top(help.cell); this.#effects.puff(p.x, p.y + 10, 70, 2); this.#effects.flash(p.x, p.y, 130, 0x9fffd0, 0.8); } break;
        case 'dry': { const p = this.#top(event.cell); this.#effects.puff(p.x, p.y + 10, 60, 1.6); break; }
        case 'fired': {
          const b = colony.buildings.find(({ id }) => id === event.building), stood = b && this.#stood.get(b.id);
          const at = b === undefined ? event.at : this.#barrel(b, event.at);
          this.#effects.flash(at.x, at.y, event.building === null ? 26 : 34, tintOf(event.building === null ? 'ship' : 'turret', event.side), 0.1);
          if (stood !== undefined) { stood.recoil = 1; stood.search.off = stood.search.to = 0; }
          else if (event.building !== null) this.#beside?.fired(event.building);
          break;
        }
        case 'shipHit': this.#effects.sparks(event.at.x, event.at.y, 3, 18, 0xffd08a); break;
        case 'missileDown': this.#effects.boom(event.at.x, event.at.y, 20); break;
        case 'shipDown': this.#effects.boom(event.at.x, event.at.y, 26); this.#ships.down(event.ship); this.#shake = 0.4; break;
        case 'rippled': this.#ships.ripple(event.ship); this.#effects.flash(event.at.x, event.at.y, 30, 0x8fe8ff, 0.2); break;
        case 'rammed': this.#effects.sparks(event.at.x, event.at.y, 16, 60, 0xffd08a); this.#effects.flash(event.at.x, event.at.y, 130, 0xfff0c0, 0.2); this.#shake = 0.6; break;
        case 'rocketHit': this.#effects.boom(event.at.x, event.at.y, 13); break;
        case 'dented': this.#effects.blast(event.at.x, event.at.y, 34); this.#shake = 1; break;
        case 'sunk': for (const [x, y, size] of [[0, 0, 70], [-46, 14, 40], [50, -10, 44], [8, 34, 36]] as const) this.#effects.blast(event.at.x + x, event.at.y + y, size); this.#shake = 2; break;
        case 'landed': this.#land(event.cell, event.warhead); break;
        case 'soaked': this.#struck = 1; this.#effects.flash(event.at.x, event.at.y, 170, 0xc890ff, 0.3); this.#effects.boom(event.at.x, event.at.y, 17); this.#effects.ring(event.at.x, event.at.y, 120, 0xc890ff, 0.5); this.#shake = 0.5; break;
        case 'spread': { const p = this.#top(event.cell); this.#effects.flash(p.x, p.y, 120, 0xff7a2a, 0.5); this.#effects.sparks(p.x, p.y, 10, 40, 0xffb050); break; }
        case 'hit': case 'destroyed': {
          // The fire is on the side the shot came from.
          const p = this.#top(event.cell), dx = event.at.x - p.x, dy = event.at.y - p.y, far = Math.max(1, Math.sqrt(dx * dx + dy * dy));
          this.#effects.boom(p.x + (dx / far) * 9, p.y + (dy / far) * 9, event.type === 'hit' ? 22 : 40);
          this.#shake = event.type === 'hit' ? 0.7 : 1;
          break;
        }
        case 'shielded': { const p = this.#top(event.cell); this.#effects.shell(p.x, p.y + 14); break; }
        default: break;
      }
    }
  }
  /** Where a cell is drawn. On a broken rock its piece has taken it along. */
  #spot(cell: number, high = 0): Point {
    const p = inPicture(ground(cell)), { x, y } = this.#shards?.carry(p) ?? p;
    return { x, y: y - high };
  }
  #top(cell: number): Point { return this.#spot(cell, 18); }
  /** The end of the barrel, as it is drawn, that a shot from here left. */
  #barrel(b: Building, from: Point): Point {
    const gun = gunOf(b.kind), p = this.#spot(b.cell), far = (q: Point): number => (q.x - from.x) ** 2 + (q.y - from.y) ** 2;
    const ends = gun === undefined ? [] : muzzlesOf(gun, b.aim).map(({ x, y }) => ({ x: p.x + x, y: p.y + y }));
    return ends.reduce((best, q) => (far(q) < far(best) ? q : best), ends[0] ?? from);
  }
  /** What a warhead does to the ground and the air. What it does to a building follows from the hits it makes. */
  #land(cell: number, warhead: Warhead): void {
    const p = this.#spot(cell, 6);
    if (warhead !== 'decoy') this.#char(p, warhead === 'scatter' ? 46 : 70);
    switch (warhead) {
      case 'blast': case 'breaker': this.#effects.blast(p.x, p.y, warhead === 'blast' ? 30 : 34); this.#shake = 1.3; break;
      case 'scatter': for (const [x, y] of [[0, 0], [-26, 10], [24, 12]] as const) this.#effects.blast(p.x + x, p.y + y, 14); this.#shake = 0.9; break;
      case 'burner': this.#effects.flash(p.x, p.y, 230, 0xff6a20, 0.7); this.#effects.boom(p.x, p.y, 28); this.#effects.ring(p.x, p.y, 150, 0xff7a2a, 0.6); this.#effects.sparks(p.x, p.y, 18, 70, 0xffa040); this.#shake = 0.8; break;
      case 'decoy': this.#effects.puff(p.x, p.y, 40, 1.2); this.#effects.sparks(p.x, p.y, 8, 40, 0x9ff0e0); break;
    }
  }

  draw(state: GameState, rock: number, look: Look, part: number, dt: number): void {
    const colony = colonyAt(state, rock);
    if (colony === undefined) return;
    this.#time += dt;
    this.#layRock(state, colony);
    this.#beside?.update(state, part, dt);
    this.#harbour?.update(harbourOf(state), NIGHT, dt);
    this.#stepBack(look.all === true, dt);
    this.#darken(state, colony, dt);
    this.#shards?.prepare();
    this.#shards?.pose(1, dt);
    this.#layTiles(state, colony, look);
    this.#stand(state, colony, dt);
    this.#watch(state, colony, look.title?.wide === true, dt);
    this.#below.begin();
    this.#above.begin();
    this.#blaze(state, colony);
    this.#smoulder(dt);
    if (areBurning(state) && colony.rock === 0) this.#stoke(state);
    this.#cover(state, colony, dt);
    this.#target(colony, state.crisis.closer);
    this.#evening(colony, look.title);
    this.#ships.draw(state, colony, part, dt, look.title === undefined, this.#below, this.#above);
    this.#missiles.draw(state, colony, part, dt, look.title !== undefined, this.#above);
    this.#passBy(state, colony, part, look);
    this.#visit(state, colony, part, dt, look);
    this.#leaving.draw(state, rock, part, dt, this.#below, this.#above);
    drawShots(colony, part, this.#above);
    this.#below.end();
    this.#above.end();
    this.#effects.update(dt);
    this.#shake = Math.max(0, this.#shake - dt * 3);
    this.#drift(rock === 0 && state.burn.flight !== null, dt);
    this.#tide.update(rock === 0 ? state : null, this.#sky, this.#app, { top: this.#room.top, free: this.#app.screen.height - this.#room.top - this.#room.bottom }, dt, this.#fresh, (state.tick + part) / TICKS_PER_SECOND);
    this.#world.rotation = this.#tide.lean;
    const go = Math.exp(-dt * 4.5);
    this.#pan = { x: this.#pan.x * go, y: this.#pan.y * go };
    this.#world.x = this.#app.screen.width / 2 + this.#aside + this.#pan.x * this.#world.scale.x;
    this.#fresh = false;
    this.#world.y = this.#middle - LIFT * this.#away * this.#world.scale.y + Math.sin(this.#time * 60) * (motion.calm ? 0 : this.#shake * 4) + this.#pan.y * this.#world.scale.y;
  }

  /** The fire in the engines of the great tide, seen from above, because the bells under the rock are often out of sight. It is steady: only burning hard makes it larger. */
  #stoke(state: GameState): void {
    const { hard } = state.crisis;
    for (const { cell } of enginesHere(state)) {
      const p = this.#top(cell);
      this.#below.spot(p.x, p.y + 12, hard ? 130 : 84, hard ? 0x5ab4ff : 0xff8a3a, 0.75);
      this.#above.spot(p.x, p.y - 8, hard ? 46 : 28, hard ? 0xc8ecff : 0xffdca0, 0.9);
    }
  }
  #drift(flying: boolean, dt: number): void {
    this.#away = motion.calm ? Number(flying) : this.#away + (Number(flying) - this.#away) * (1 - Math.exp(-dt * 1.6));
    this.#dust.clear();
    if (motion.calm || this.#away < 0.02) return;
    const { width, height } = this.#app.screen;
    for (let n = 0; n < 22; n += 1) {
      const near = 0.4 + ((n * 37) % 10) / 16, x = ((n * 0.6180339) % 1) * width, y = (((n * 0.377 + this.#time * 0.16 * near) % 1) * 1.1 - 0.05) * height;
      this.#dust.moveTo(x, y).lineTo(x, y - 26 * near * this.#away).stroke({ color: 0xcfe0ff, width: 1.4 * near, alpha: 0.5 * near * this.#away, cap: 'round' });
    }
  }

  /** What there is to see behind the title, besides the game. */
  #evening(colony: Colony, title: TitleLook | undefined): void {
    if (title === undefined) return;
    const { dusk, passers } = title;
    this.#rock.tint = this.#things.tint = this.#craters.tint = dim(DUSK.ground, dusk);
    this.#sky.tint = dim(DUSK.sky, dusk);
    for (const { kind, cell, on } of dusk === 0 ? [] : colony.buildings) {
      const high = WINDOWS[kind], p = this.#spot(cell, high);
      if (high === undefined || !on) continue;
      this.#below.spot(p.x, p.y, 58, 0xffb45a, 0.55 * dusk);
      this.#below.spot(p.x, p.y, 20, 0xffe6b0, 0.6 * dusk);
    }
    this.#flames.begin();
    for (const turned of this.#passers.values()) turned.view.visible = false;
    for (const { look, x, y, heading, size } of passers) {
      let turned = this.#passers.get(look);
      if (turned === undefined) { turned = new Turned(this.#art, look, size); this.#passers.set(look, turned); this.#far.addChild(turned.view); }
      turned.view.visible = true;
      turned.pose(x, y, heading);
      turned.burn(this.#flames, 0.6, motion.calm ? 0 : Math.random() * 0.25);
    }
    this.#flames.end();
  }

  /** Back until everything that lies together is on the screen, and forward again to one of them. */
  #stepBack(all: boolean, dt: number): void {
    const to = all ? 1 : 0;
    if (this.#all === to) return;
    // Whoever arrives there is there at once.
    this.#all = motion.calm || this.#time === dt ? to : to > this.#all ? Math.min(to, this.#all + dt * CLOSES) : Math.max(to, this.#all - dt * CLOSES);
    this.resize(this.#room.top, this.#room.bottom);
  }
  /** Nobody lives there: no light in any window, until somebody comes and turns the lamps on again. */
  #darken(state: GameState, colony: Colony, dt: number): void {
    const dark = isDark(state, colony), gloom = this.#gloom.update(dark, dt);
    this.#rock.tint = this.#things.tint = this.#craters.tint = dim(DUSK.ground, gloom);
  }

  /** Leans back for a battle, and forward again when it is over. */
  #watch(state: GameState, colony: Colony, wide: boolean, dt: number): void {
    const to = wide || (isWar(state) && colony.ships.length + colony.missiles.length > 0) ? 1 : 0, close = this.near && colony.owner !== 'us' ? 1 : 0;
    if (this.#up === to && this.#in === close) return;
    const move = (from: number, goal: number): number => (motion.calm || this.#fresh ? goal : goal > from ? Math.min(goal, from + dt * ZOOM) : Math.max(goal, from - dt * ZOOM * 0.5));
    this.#up = move(this.#up, to);
    this.#in = move(this.#in, close);
    this.resize(this.#room.top, this.#room.bottom);
  }

  #layRock(state: GameState, colony: Colony): void {
    const broken = beltRock(state, colony.rock)?.broken === true, laid = `${state.seed}|${colony.rock}|${colony.owner}|${colony.site.craters.length}|${String(broken)}|${colony.site.seams.filter((seam) => seam !== null).length}|${String(besideHarbour(state))}`;
    if (this.#laid === laid) return;
    const sky = colony.owner === 'us' ? skyOf(state.condition) : 'sky-war';
    this.#art.later(sky).then((texture) => { if (this.#laid === laid && !this.#sky.destroyed) this.#sky.texture = texture; }, () => undefined);
    // A new crater is no reason for a hauler that is here to fade in again.
    const here = `${state.seed}|${colony.rock}|`;
    if (!this.#laid.startsWith(here)) this.#comings.clear();
    this.#laid = laid;
    this.#ships.clear();
    this.#missiles.clear();
    this.#up = this.#in = 0;
    for (const { mark } of this.#ashes) mark.destroy();
    this.#ashes = [];
    this.#fresh = true;
    for (const sprite of this.#seams.values()) sprite.destroy();
    for (const stood of this.#stood.values()) stood.view.destroy({ children: true });
    this.#seams.clear();
    this.#stood.clear();
    this.#join(state, colony);
    const look = landOf(state, colony), holes = colony.site.craters.filter((c) => !CRATERS.includes(c));
    this.#show(this.#rock, look, 'home', laid);
    for (const old of this.#craters.removeChildren()) old.destroy();
    this.#shards?.destroy();
    this.#shards = null;
    this.#harbour?.view.destroy({ children: true });
    this.#harbour = null;
    // It has lamps of its own.
    if (isHarbour(state, colony.rock)) { this.#harbour = new Harbour(this.#art); this.#world.addChildAt(this.#harbour.view, this.#world.getChildIndex(this.#rock)); }
    this.#rock.visible = !broken && this.#harbour === null;
    this.#things.visible = this.#harbour === null;
    if (broken) this.#art.later(look).then((texture) => {
      if (this.#laid !== laid || this.#world.destroyed) return;
      this.#shards = new Shards(this.#art, this.#app.renderer, texture).finish();
      this.#shards.dig(holes.map((cell) => inPicture(ground(cell))));
      this.#world.addChildAt(this.#shards.view, 0);
    }, () => undefined);
    for (const cell of broken ? [] : holes) {
      const hole = new Sprite(), p = this.#spot(cell);
      hole.position.set(p.x, p.y);
      this.#craters.addChild(hole);
      this.#show(hole, 'crater-new', 'crater-new', laid);
    }
    colony.site.seams.forEach((seam, cell) => {
      if (seam === null) return;
      const name = seamArt(seam), sprite = place(new Sprite(this.#art.still(name)), name), p = this.#spot(cell);
      sprite.position.set(p.x, p.y);
      sprite.zIndex = p.y * 10;
      this.#things.addChild(sprite);
      this.#seams.set(cell, sprite);
    });
  }

  /** Lays the others next to this one, when they are one place. Whoever crosses over sees the view glide there, and no cut. */
  #join(state: GameState, colony: Colony): void {
    const { rock } = colony;
    const from = this.#shown === null ? null : wayBetween(state, this.#shown, rock), p = this.#all * this.#all * (3 - 2 * this.#all);
    if (this.#shown !== rock) this.#gloom = new Gloom(isDark(state, colony));
    this.#shown = rock;
    this.#pieces = state.joining.pieces;
    this.#atHarbour = besideHarbour(state);
    this.#here = placeOf(state, rock) ?? (this.#atHarbour && rock === 0 ? { x: 0, y: 0 } : null);
    // Seen from far enough back nothing has to move at all.
    if (from !== null && !motion.calm) this.#pan = { x: from.x * (1 - p), y: from.y * (1 - p) };
    if (this.#here === null) this.#all = 0;
    this.resize(this.#room.top, this.#room.bottom);
    this.#beside?.destroy();
    this.#beside = this.#here === null ? null : new Beside(this.#art, state, rock);
    if (this.#beside === null) return;
    const { behind, between, before } = this.#beside;
    this.#world.addChildAt(behind, this.#world.getChildIndex(this.#rock));
    this.#world.addChildAt(between, this.#world.getChildIndex(this.#tiles));
    this.#world.addChildAt(before, this.#world.getChildIndex(this.#things) + 1);
  }

  /** Puts a picture on a sprite once it is here, unless another rock has been laid out in the meantime. */
  #show(sprite: Sprite, name: string, size: string, laid: string): void {
    if (name === 'home') { sprite.texture = this.#art.still(name); place(sprite, size); return; }
    this.#art.later(name).then((texture) => { if (this.#laid === laid && !sprite.destroyed) { sprite.texture = texture; place(sprite, size); } }, () => undefined);
  }

  #dish(cell: number, reach: number): Graphics {
    const p = this.#spot(cell), w = 32 * 2 * reach, h = w * FLAT;
    return this.#tiles.poly([p.x, p.y - h, p.x + w, p.y, p.x, p.y + h, p.x - w, p.y]);
  }

  #layTiles(state: GameState, colony: Colony, look: Look): void {
    const key = `${look.kind ?? ''}|${look.cell ?? ''}|${state.plans.owned.length}|${state.quick.free.length}|${colony.buildings.length}|${this.#laid}|${isTide(state)}`;
    const p = look.cell === null ? null : this.#spot(look.cell);
    this.#ghost.visible = look.kind !== null && p !== null;
    if (p !== null) this.#ghost.y = p.y - 5 - 2 * Math.sin(this.#time * 4);
    if (key === this.#look) return;
    this.#look = key;
    this.#tiles.clear();
    // Where engines go is lit for as long as the great tide wants them, whatever stands there now.
    for (const cell of isTide(state) && colony.rock === 0 ? openBells(state) : []) this.#dish(cell, 0.5).fill({ color: 0x5ab4ff, alpha: 0.16 }).stroke({ color: 0x8fd0ff, width: 2.2, alpha: 0.95 });
    for (const cell of look.kind === null ? [] : openTo(state, colony, look.kind)) this.#dish(cell, 0.45).fill({ color: 0xffc460, alpha: 0.2 }).stroke({ color: 0xffd68c, width: 1.8, alpha: 0.95 });
    if (look.cell === null || p === null) return;
    const kind = look.kind ?? colony.buildings.find((b) => b.cell === look.cell)?.kind;
    if (kind === 'refinery' || kind === 'shield' || kind === 'habitat' || kind === 'canteen') this.#dish(look.cell, 1.48).fill({ color: 0x78f0dc, alpha: 0.07 }).stroke({ color: 0x96fae6, width: 1.6, alpha: 0.6 });
    this.#dish(look.cell, 0.49).fill({ color: 0x82f5e1, alpha: 0.28 }).stroke({ color: 0xb9fff0, width: 2.4 });
    if (look.kind !== null) {
      this.#face(this.#ghost, gunOf(look.kind)?.base ?? look.kind);
      this.#ghost.x = p.x;
      this.#ghost.zIndex = p.y * 10 + 2;
      this.#ghost.alpha = effectHere(state, colony, look.kind, look.cell).startsWith('Touches no') ? 0.6 : 0.88;
      this.#things.addChild(this.#ghost);
    }
  }

  #face(sprite: Sprite, name: string): Sprite {
    this.#faces.set(sprite, name);
    if (!isLate(name)) { sprite.texture = this.#art.still(name); return place(sprite, name); }
    this.#art.later(name).then((texture) => { if (!sprite.destroyed && this.#faces.get(sprite) === name) { sprite.texture = texture; place(sprite, name); } }, () => undefined);
    return place(sprite, name);
  }

  #raise(b: Building): Stood {
    const view = new Container(), p = this.#spot(b.cell), gun = gunOf(b.kind), name = gun?.base ?? b.kind;
    const body = this.#face(new Sprite(), name), scaffold = place(new Sprite(this.#art.still('scaffold')), 'scaffold');
    const mask = new Graphics(), mark = new Graphics();
    const head = gun === undefined ? null : headOf(gun);
    view.position.set(p.x, p.y);
    view.zIndex = p.y * 10 + 1;
    // A second, smaller tower in front of the first shows a deep drill.
    const deep = place(new Sprite(this.#art.still('mine')), 'mine');
    deep.scale.set(deep.scale.x * 0.56, deep.scale.y * 0.56);
    deep.position.set(-19, 7);
    deep.visible = false;
    view.addChild(scaffold, body, deep);
    if (head !== null) view.addChild(head);
    const kitchen = isCanteen(b.kind) ? new Kitchen(this.#face(new Sprite(), 'canteen_dark'), this.#art.still('smoke')) : null;
    if (kitchen !== null) view.addChild(kitchen.view);
    view.addChild(mask, mark);
    this.#things.addChild(view);
    // Power is off, but nothing is broken.
    mark.circle(0, 0, 9).fill({ color: 0x10131c, alpha: 0.92 }).stroke({ color: 0xffb347, width: 1.6 })
      .poly([1.5, -6, -4, 1, -0.5, 1, -1.5, 6, 4, -1, 0.5, -1]).fill(0xffb347);
    mark.position.set(0, -52);
    return { view, body, gun, head, scaffold, mask, mark, deep, kitchen, recoil: 0, smoke: Math.random(), search: newSearch(), tag: null };
  }

  /** Puts up the caretakers' flag, or their glue, or takes either away. */
  #tag(stood: Stood, is: 'flag' | 'glue' | null): void {
    stood.tag?.sprite.destroy();
    stood.tag = is === null ? null : { is, sprite: stood.view.addChild(this.#face(new Sprite(), is)) };
  }

  #stand(state: GameState, colony: Colony, dt: number): void {
    const alive = new Set(colony.buildings.map((b) => b.id));
    for (const [id, stood] of this.#stood) {
      if (alive.has(id)) continue;
      stood.view.destroy({ children: true });
      this.#stood.delete(id);
    }
    for (const [cell, seam] of this.#seams) {
      const worked = colony.buildings.some((b) => b.cell === cell), p = this.#spot(cell), size = sizeOf(seamArt('ember'));
      seam.position.set(p.x + (worked ? 17 : 0), p.y - (worked ? 5 : 0));
      seam.width = size.width * (worked ? 0.55 : 1.02);
      seam.height = size.height * (worked ? 0.55 : 1.02);
    }
    const busy = targetsOver(colony).length > 0 || colony.ships.some(({ mode }) => mode === 'dying');
    this.#bells.view.visible = colony.rock === 0;
    for (const p of this.#bells.burn(firesOf(colony, areBurning(state) ? (state.crisis.hard ? 1.6 : 1) : state.burn.flight === null ? 0 : 1), dt)) if (Math.random() < dt * 3) this.#effects.puff(p.x, p.y - 10, 34, 1.6);
    for (const b of colony.buildings) {
      let stood = this.#stood.get(b.id);
      if (stood === undefined) { stood = this.#raise(b); this.#stood.set(b.id, stood); }
      if (this.#shards !== null) { const p = this.#spot(b.cell); stood.view.position.set(p.x, p.y); }
      const done = Math.min(1, b.built / BUILD_TICKS), ready = finished(b);
      stood.scaffold.visible = !ready;
      stood.body.mask = ready ? null : stood.mask;
      stood.mask.visible = !ready;
      if (stood.head !== null) stood.head.visible = ready;
      if (!ready) {
        const line = -88 + 112 * (1 - done);
        stood.mask.clear().rect(-60, line, 120, 160).fill(0xffffff);
        if (Math.random() < dt * 14) { const p = this.#spot(b.cell); this.#effects.sparks(p.x + (Math.random() - 0.5) * 34, p.y + line + 6, 2, 12, 0x8fd8ff); }
      }
      // What has stopped goes dull. What is damaged is scorched, and smokes.
      stood.body.tint = b.hurt ? 0x8d7468 : b.on || !ready || markOn(state, b) === 'glue' ? 0xffffff : 0x8f94a6;
      stood.deep.visible = state.quick.deep.includes(b.id);
      stood.deep.tint = stood.body.tint;
      const tag = markOn(state, b);
      if (tag !== (stood.tag?.is ?? null)) this.#tag(stood, tag);
      stood.mark.visible = ready && !b.hurt && !b.on && tag !== 'glue' && !isDark(state, colony);
      if (b.hurt) {
        stood.smoke += dt * 2.6;
        if (stood.smoke > 1) { stood.smoke = 0; const p = this.#top(b.cell); this.#effects.puff(p.x + 2, p.y - 6, 40, 1.9); this.#effects.flash(p.x, p.y + 6, 40, 0xff6a20, 0.45); }
      }
      if (stood.head !== null && stood.gun !== undefined) {
        stood.recoil = Math.max(0, stood.recoil - dt * 9);
        const awake = ready && !b.hurt && b.on && b.restUntil <= state.tick && !(colony.owner === 'us' && state.rules.turretsNeedAlert && !colony.alert);
        search(stood.search, !awake ? 'still' : busy ? 'alarm' : motion.calm ? 'still' : 'idle', dt, stood.gun.pace);
        pointHead(stood.head, this.#art, stood.gun, b.aim + stood.search.off, stood.recoil);
        stood.head.tint = stood.body.tint;
      }
      if (stood.kitchen !== null) { stood.kitchen.view.visible = ready; stood.kitchen.pose(this.#time, b.on && !b.hurt, motion.calm); }
      // An engine that burns glows from inside, and steams. One that waits only has its lamp.
      if (b.kind === 'engine' && b.on && !b.hurt && state.burn.flight !== null) {
        const p = this.#top(b.cell);
        if (Math.random() < dt * 7) this.#effects.flash(p.x, p.y - 10, 44, 0xff9a40, 0.3);
        if (!motion.calm && Math.random() < dt * 2.2) this.#effects.puff(p.x + 4, p.y - 20, 22, 1.7);
      }
      if (b.kind === 'shield' && b.on && b.restUntil <= state.tick && Math.random() < dt * 1.6) { const p = this.#top(b.cell); this.#effects.flash(p.x, p.y - 14, 34, 0x59d8ff, 0.5); }
      // The tower stands still. Only the point of the drill is busy.
      if (b.kind === 'mine' && b.on && !isIdle(state, colony) && !motion.calm) {
        const pit = this.#spot(b.cell, 3);
        if (Math.random() < dt * 0.7) { this.#effects.ember(pit.x, pit.y, 28, 0xffa844, 1.8); this.#effects.sparks(pit.x, pit.y, 2, 11, 0xffc46a); }
        if (Math.random() < dt * 0.3) this.#effects.puff(pit.x + 5, pit.y, 13, 1.5);
      }
    }
  }

  /** The ground stays black for a while after a warhead, and burns. */
  #char({ x, y }: Point, size: number): void {
    const mark = new Sprite(this.#art.glow);
    mark.anchor.set(0.5);
    mark.tint = 0x0a0402;
    mark.position.set(x, y);
    mark.width = size * 1.5;
    mark.height = size * 1.5 * FLAT;
    this.#craters.addChild(mark);
    this.#ashes.push({ x, y, size, mark, age: 0, smoke: 0, burst: 0.7 + Math.random() * 1.6 });
  }
  /** Embers, smoke that leans in the wind, and now and then something that had not gone off yet. */
  #smoulder(dt: number): void {
    for (const ash of this.#ashes) {
      ash.age += dt;
      const hot = Math.max(0, 1 - ash.age / BURNS);
      ash.mark.alpha = 0.9 * Math.min(1, (SCORCHED - ash.age) / 4);
      if (hot === 0) continue;
      this.#below.spot(ash.x, ash.y, ash.size * (0.7 + 0.5 * hot), 0xff6a1e, hot * (motion.calm ? 0.5 : 0.4 + 0.2 * Math.sin(this.#time * 11 + ash.x)));
      ash.smoke += dt * (1.2 + 3.4 * hot);
      if (ash.smoke > 1) { ash.smoke = 0; this.#effects.puff(ash.x + (Math.random() - 0.5) * ash.size * 0.4, ash.y, 24 + ash.size * 0.3, 2.4, 74, 34); }
      if (Math.random() < dt * 5 * hot) this.#effects.sparks(ash.x, ash.y - 4, 1, 30, 0xffb050);
      ash.burst -= dt;
      if (ash.burst > 0 || ash.age > BURNS * 0.7) continue;
      ash.burst = 1.4 + Math.random() * 3;
      this.#effects.boom(ash.x + (Math.random() - 0.5) * ash.size * 0.6, ash.y - 6, 9 + Math.random() * 7);
    }
    for (const { mark, age } of this.#ashes) if (age >= SCORCHED) mark.destroy();
    this.#ashes = this.#ashes.filter(({ age }) => age < SCORCHED);
  }
  /** The great shield, for as long as it stops anything: the weaker it is, the fainter. */
  #cover(state: GameState, colony: Colony, dt: number): void {
    const stops = greatShield(state, colony.rock);
    this.#struck = Math.max(0, this.#struck - dt * 2.5);
    this.#dome.visible = stops > 0;
    this.#dome.alpha = (0.1 + 0.016 * Math.min(stops, 16)) * (motion.calm ? 1 : 0.9 + 0.1 * Math.sin(this.#time * 1.7)) + this.#struck * 0.4;
  }

  /** A ring round whatever the player has marked, in the air or on the ground. */
  #target(colony: Colony, closer: number | null): void {
    if (colony.focus === null) return;
    const ship = targetsOver(colony, 'us').find(({ id }) => id === colony.focus), building = colony.buildings.find(({ id }) => id === colony.focus);
    const at = ship !== undefined ? inPicture(ship, ship.high) : building !== undefined ? this.#top(building.cell) : null;
    if (at === null) return;
    const turn = motion.calm ? 0 : this.#time * 1.5, size = colony.ships.find(({ id }) => id === colony.focus)?.hull === 'contempt' ? 74 : colony.focus === closer ? 36 * CLOSER : 36;
    for (let n = 0; n < 4; n += 1) {
      const a = turn + n * (Math.PI / 2);
      this.#above.beam({ x: at.x + Math.cos(a) * size, y: at.y + Math.sin(a) * size }, { x: at.x + Math.cos(a + 0.8) * size, y: at.y + Math.sin(a + 0.8) * size }, 7, 0xffc060, 1);
    }
  }

  /** Fires stand on whatever they are burning. */
  #blaze(state: GameState, colony: Colony): void {
    const frames = this.#art.strip('fire', 8), burning = state.barrage.fires.filter(({ rock }) => rock === colony.rock);
    for (const [cell, sprite] of this.#fires) if (!burning.some((fire) => fire.cell === cell)) { sprite.destroy(); this.#fires.delete(cell); }
    for (const { cell } of burning) {
      let fire = this.#fires.get(cell);
      const p = this.#spot(cell);
      if (fire === undefined) {
        fire = new Sprite();
        fire.anchor.set(0.5, 1);
        fire.zIndex = p.y * 10 + 3;
        this.#things.addChild(fire);
        this.#fires.set(cell, fire);
      }
      fire.position.set(p.x, p.y + 6);
      const frame = frames[Math.floor(this.#time * 10 + cell * 3) % 8];
      if (frame !== undefined) { fire.texture = frame; fire.width = 58; fire.height = 72; }
      this.#below.spot(fire.x, fire.y - 18, 110, 0xff7a2a, motion.calm ? 0.4 : 0.35 + 0.1 * Math.sin(this.#time * 9 + cell));
    }
  }

  #visit(state: GameState, colony: Colony, part: number, dt: number, { title, parting }: Look): void {
    // Only Anvil has visitors. The hauler makes room for the last one.
    const home = colony.rock === 0, pose = title !== undefined ? title.hauler : home && parting === undefined && !isPatches(state) ? haulerPose(state, part) : null;
    const now = state.tick + part, seen = this.#comings.follow(pose, dt, now - this.#drawn);
    this.#drawn = now;
    this.#beam.clear();
    this.#haulers.forEach((ship, n) => {
      const shown = seen[n];
      ship.view.visible = shown !== undefined;
      if (shown === undefined) return;
      const { alpha, pose: { x, y, heading, thrust, moored } } = shown;
      ship.view.alpha = alpha;
      ship.pose(x, y, heading);
      ship.burn(this.#below, thrust, motion.calm ? 0 : Math.random() * 0.25);
      if (moored === 0) return;
      for (let slice = 0; slice < 9; slice += 1) {
        const k = 1 - slice / 9;
        this.#beam.poly([DOCK.x - 26 * k, DOCK.y + 14, DOCK.x + 26 * k, DOCK.y + 14, 4 + 62 * k, -10, 4 - 62 * k, -10]).fill({ color: 0xffd68c, alpha: 0.02 * moored * alpha });
      }
    });
    if (parting !== undefined) { this.#leave(parting); return; }
    if (this.#neighbours === null && isPatches(state)) { this.#neighbours = new Neighbours(this.#art, state); this.#far.addChildAt(this.#neighbours.view, 0); }
    this.#neighbours?.update(state, dt);
    if (this.#empty === null && isOwned(state)) { this.#empty = new Empty(this.#art); this.#far.addChildAt(this.#empty.far, 0); this.over.addChild(this.#empty.bag); }
    this.#empty?.update(state, dt, (cell) => this.#spot(cell));
    this.#callers.view.visible = home;
    if (home) this.#callers.draw(state, part, this.#below);
    const odo = home ? odoPose(state, part) : null;
    if (this.#odo !== null) this.#odo.view.visible = odo !== null;
    if (odo !== null) {
      if (this.#odo === null) { this.#odo = new Turned(this.#art, state.tale !== null && Number.parseInt(state.contract) >= 3 ? 'freighter' : 'odo'); this.#guests.addChild(this.#odo.view); }
      this.#odo.pose(odo.x, odo.y, odo.heading);
      this.#odo.burn(this.#below, odo.thrust, motion.calm ? 0 : Math.random() * 0.25);
    }
    const visitor = home ? flybyPose(state, part) : null;
    this.#visitor.view.visible = visitor !== null;
    if (visitor === null) { this.#flashed = false; return; }
    this.#visitor.pose(visitor.x, visitor.y, visitor.heading);
    this.#visitor.burn(this.#below, visitor.thrust, motion.calm ? 0 : Math.random() * 0.25);
    if (visitor.flash && !this.#flashed) {
      this.#flashed = true;
      this.#effects.flash(visitor.x + Math.cos(visitor.heading) * 44, visitor.y + Math.sin(visitor.heading) * 34, 520, 0xffffff, 0.5);
    }
  }

  /** His boat casts off, and does not get far. */
  #leave(parting: number): void {
    if (this.#odo !== null) this.#odo.view.visible = false;
    this.#visitor.view.visible = false;
    if (this.#parting === null) { this.#parting = new Parting(this.#art); this.#guests.addChild(this.#parting.view); }
    if (this.#parting.draw(parting, this.#effects, this.#below, this.#above)) this.#shake = 0.8;
    if (!motion.calm) this.resize(this.#room.top, this.#room.bottom);
  }

  /** Whatever goes by behind the rock while the game is played, and does nothing. */
  #passBy(state: GameState, colony: Colony, part: number, { title }: Look): void {
    // Whoever looks at the title is not to know of any of them.
    if (title !== undefined) { this.#halls.visible = false; return; }
    const home = colony.rock === 0, halls = home ? hallsLight(state) : 0, pose = home ? gunshipPose(state, part) : null;
    this.#halls.visible = halls > 0;
    this.#halls.alpha = halls * (motion.calm ? 0.9 : 0.86 + 0.1 * Math.sin(this.#time * 0.9));
    let ship = this.#passers.get('contempt');
    this.#flames.begin();
    if (ship !== undefined) ship.view.visible = pose !== null;
    if (pose === null) { this.#flames.end(); return; }
    if (ship === undefined) { ship = new Turned(this.#art, 'contempt', 0.9); this.#passers.set('contempt', ship); this.#far.addChild(ship.view); }
    ship.pose(pose.x, pose.y, pose.heading);
    ship.burn(this.#flames, pose.thrust, motion.calm ? 0 : Math.random() * 0.25);
    this.#flames.end();
  }

  destroy(): void {
    this.#shards?.destroy();
    this.#parting?.destroy();
    for (const view of [this.#sky, this.#tide.view, this.#dust, this.#world]) { this.#app.stage.removeChild(view); view.destroy({ children: true }); }
  }
}
