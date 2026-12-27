/** The picture of the courthouse from inside: the hall that everybody has left, and the archive under it, where a lamp is always on. Odo goes through both. */
import { Container, Graphics, Sprite, type Application, type Texture } from 'pixi.js';
import { distance, type Point } from '@game/board';
import type { Art } from './art';
import { Effects } from './Effects';
import { Lights } from './Lights';
import { motion } from './motion';

/** The pictures from tools/models/hall.py: how big a room is, where the middle of its floor is, and how many px one unit of that floor has across and down. */
const ROOM = { width: 440, height: 470, x: 220, y: 292, across: 42 * Math.SQRT1_2, down: 42 * Math.SQRT1_2 * 0.625, up: 42 * 0.78 } as const;
const MAN = { size: 110, x: 55, y: 88 } as const;
/** How far the archive is below the hall in the picture. */
const BELOW = 560;
type Floor = 'up' | 'down';
interface Spot extends Point { readonly floor: Floor }
/** Where he can be sent. */
export type Place = 'outside' | 'middle' | 'chair' | 'letters' | 'copies' | 'table' | 'seat';
const SPOTS: Readonly<Record<Exclude<Place, 'outside'>, Spot>> = {
  middle: { floor: 'up', x: 0.9, y: 0.6 }, chair: { floor: 'up', x: 1.55, y: -0.2 }, letters: { floor: 'up', x: 0.2, y: 2.3 }, copies: { floor: 'up', x: -1.9, y: -1.6 },
  table: { floor: 'down', x: -0.35, y: -1.1 }, seat: { floor: 'down', x: 1.5, y: -0.45 },
};
/** The side entrance, the head of the stairs, and both ends of them below. */
const DOOR: Spot = { floor: 'up', x: 2.1, y: 3.3 }, STAIRS: Spot = { floor: 'up', x: 2.95, y: -1.9 }, DOWN: Spot = { floor: 'down', x: -2.75, y: -2.4 }, FOOT: Spot = { floor: 'down', x: -2.6, y: -0.3 };
/** How high the stairs are where he comes into the archive, in units. */
const HIGH = 1.9;
const PACE = 2.3, STEP = 0.42;
/** The lamp on the table, and what stands beside it for the old recordings. In the picture of the archive, from the middle of its floor. */
const LAMP = { x: 0.3, y: 0.92, high: 1.4 } as const, SPOOL = { x: 0.35, y: 0.5, high: 1.1 } as const, TEA = { x: -0.45, y: -2.55, high: 0.6 } as const;
/** What we look at, from the middle of the hall's floor, and how closely: the hall, the archive, and Odo when he has sat down. */
const VIEWS = { hall: { x: 0, y: -40, zoom: 1 }, archive: { x: 14, y: BELOW - 34, zoom: 1.32 }, seat: { x: 26, y: BELOW - 6, zoom: 2.05 } } as const;
/** Seconds that it takes us to come closer to him. */
const LEANS = 6;
/** Seconds for the first light, and for the way from one floor to the other. */
const DAWN = 1.6, SINKS = 1.1;
const MOTES = 26;
const blend = (a: number, b: number, p: number): number => [16, 8, 0].reduce((all, k) => all | (Math.round(((a >> k) & 255) + (((b >> k) & 255) - ((a >> k) & 255)) * p) << k), 0);
const inRoom = ({ x, y }: Point, high = 0): Point => ({ x: (x + y) * ROOM.across, y: (x - y) * ROOM.down - high * ROOM.up });

/** The way from one spot to another: by the stairs, when it is on the other floor. */
export function wayTo(from: Spot, to: Spot): Spot[] { return from.floor === to.floor ? [to] : [STAIRS, DOWN, FOOT, to]; }

export class Courthouse {
  readonly #app: Application;
  readonly #art: Art;
  readonly #view = new Container();
  readonly #sky = new Sprite();
  readonly #world = new Container();
  readonly #rooms: Readonly<Record<Floor, Container>> = { up: new Container(), down: new Container() };
  readonly #man = new Container();
  readonly #body = new Sprite();
  readonly #cast = new Sprite();
  readonly #foot: Sprite;
  readonly #lights: Lights;
  readonly #effects: Effects;
  readonly #veil = new Graphics();
  readonly #poses: { away?: Texture; here?: Texture; sits?: Texture } = {};
  #at: Spot | null = null;
  #way: Spot[] = [];
  #place: Place = 'outside';
  /** Whether he looks away from us, and whether to the left. */
  #facing = { away: true, left: true };
  #walked = 0;
  #age = 0;
  #steams = 0;
  /** 0 in the hall and 1 in the archive. */
  #sunk = 0;
  /** How far we have come closer to him, up to 1. */
  #leant = 0;
  /** The screen above the panel, and how large the hall is in it. */
  #screen = { x: 0, y: 0, size: 1 };

  constructor(app: Application, art: Art) {
    this.#app = app;
    this.#art = art;
    this.#lights = new Lights(art.glow);
    this.#effects = new Effects(art);
    this.#foot = new Sprite(art.glow);
    this.#foot.anchor.set(0.5);
    this.#foot.tint = 0;
    this.#foot.width = 74; this.#foot.height = 40;
    for (const sprite of [this.#body, this.#cast]) sprite.anchor.set(MAN.x / MAN.size, MAN.y / MAN.size);
    this.#cast.tint = 0;
    this.#man.addChild(this.#cast, this.#foot, this.#body);
    this.#man.visible = false;
    this.#rooms.down.y = BELOW;
    this.#world.addChild(this.#rooms.up, this.#rooms.down, this.#man, this.#lights.view, this.#effects.view);
    this.#view.addChild(this.#sky, this.#world, this.#veil);
    app.stage.addChild(this.#view);
    this.#load('sky-tribunal', (texture) => { this.#sky.texture = texture; this.#spread(); });
    this.#furnish('hall-up', this.#rooms.up);
    this.#furnish('hall-down', this.#rooms.down);
    for (const pose of ['away', 'here', 'sits'] as const) this.#load(`hall-odo-${pose}`, (texture) => { this.#poses[pose] = texture; });
    this.resize(0, 0);
  }
  /** Without a picture that part stays dark, and everything can still be read. */
  #load(name: string, then: (texture: Texture) => void): void { this.#art.later(name).then((texture) => { if (!this.#view.destroyed) then(texture); }, () => undefined); }
  #furnish(name: string, room: Container): void {
    this.#load(name, (texture) => {
      const picture = new Sprite(texture);
      picture.anchor.set(ROOM.x / ROOM.width, ROOM.y / ROOM.height);
      picture.width = ROOM.width;
      picture.height = ROOM.height;
      room.addChild(picture);
      this.#age = Math.min(this.#age, 0.2);
    });
  }

  resize(top: number, bottom: number): void {
    const { width, height } = this.#app.screen, room = Math.max(200, height - top - bottom), size = Math.min(width / 410, room / 440, 1.7);
    this.#screen = { x: width / 2, y: top + room / 2, size };
    this.#veil.clear().rect(0, 0, width, height).fill(0x05060c);
    this.#spread();
  }
  #spread(): void {
    const { width, height } = this.#app.screen, { texture } = this.#sky, cover = Math.max(width / texture.width, height / texture.height);
    this.#sky.scale.set(cover);
    this.#sky.position.set((width - texture.width * cover) / 2, (height - texture.height * cover) / 2);
  }

  draw(place: Place, plays: boolean, dt: number): void {
    this.#age += dt;
    if (place !== this.#place) this.#send(place);
    this.#walk(dt);
    const goal = this.#at?.floor === 'down' ? 1 : 0;
    this.#sunk = motion.calm ? goal : goal > this.#sunk ? Math.min(goal, this.#sunk + dt / SINKS) : Math.max(goal, this.#sunk - dt / SINKS);
    const p = this.#sunk * this.#sunk * (3 - 2 * this.#sunk);
    this.#look(p, dt);
    this.#rooms.up.alpha = 1 - p;
    // Under the ground there are no stars.
    this.#sky.alpha = 0.5 * (1 - p);
    this.#rooms.down.alpha = 0.25 + 0.75 * p;
    this.#veil.alpha = Math.max(0, 1 - this.#age / DAWN);
    this.#lights.begin();
    this.#shine(p, plays, dt);
    this.#lights.end();
    this.#pose();
    this.#effects.update(dt);
  }

  #look(p: number, dt: number): void {
    const sat = this.#place === 'seat' && this.#way.length === 0, { hall, archive, seat } = VIEWS;
    this.#leant = !sat ? 0 : motion.calm ? 1 : Math.min(1, this.#leant + dt / LEANS);
    const near = this.#leant * this.#leant * (3 - 2 * this.#leant), at = (k: 'x' | 'y' | 'zoom'): number => { const from = hall[k] + (archive[k] - hall[k]) * p; return from + (seat[k] - from) * near; };
    const { x, y, size } = this.#screen, scale = size * at('zoom');
    this.#world.scale.set(scale);
    this.#world.position.set(x - at('x') * scale, y - at('y') * scale);
  }
  #send(place: Place): void {
    this.#place = place;
    if (place === 'outside') { this.#at = null; this.#way = []; return; }
    // He comes in by the side entrance the first time.
    if (this.#at === null) this.#at = SPOTS[place].floor === 'up' ? DOOR : DOWN;
    // Whoever is on the stairs already goes on down them.
    const next = this.#way.find((spot) => spot === FOOT);
    this.#way = next === undefined || SPOTS[place].floor === 'up' ? wayTo(this.#at, SPOTS[place]) : [...this.#way.slice(0, -1), SPOTS[place]];
  }
  #walk(dt: number): void {
    let left = PACE * dt;
    while (this.#at !== null && left > 0) {
      const [next] = this.#way, from: Spot = this.#at;
      if (next === undefined) return;
      if (next.floor !== from.floor) { this.#at = next; this.#way.shift(); return; }
      const far = distance(from, next), across = next.x + next.y - from.x - from.y, down = next.x - next.y - from.x + from.y;
      if (far > 0.01) this.#facing = { away: down < 0, left: across < 0 };
      if (far <= left) { this.#at = next; this.#way.shift(); left -= far; } else { this.#at = { floor: from.floor, x: from.x + (next.x - from.x) * left / far, y: from.y + (next.y - from.y) * left / far }; left = 0; }
      this.#walked += Math.min(far, PACE * dt);
    }
  }
  /** On the stairs of the archive he is above its floor. */
  #height(at: Spot): number { return at.floor === 'down' && at.x < -2 && at.y < FOOT.y ? HIGH * Math.min(1, (FOOT.y - at.y) / (FOOT.y - DOWN.y)) : 0; }

  #pose(): void {
    const at = this.#at, sits = this.#place === 'seat' && this.#way.length === 0, still = this.#way.length === 0;
    this.#man.visible = at !== null;
    if (at === null) return;
    const high = this.#height(at), feet = inRoom(at, high), hop = still || motion.calm ? 0 : Math.abs(Math.sin((this.#walked / STEP) * Math.PI)) * 5;
    // Beside the table and among the papers he turns his back on us, to read.
    const away = still ? this.#place === 'letters' || this.#place === 'copies' || this.#place === 'middle' : this.#facing.away, left = still ? this.#place !== 'table' && this.#place !== 'letters' : this.#facing.left;
    const texture = sits ? this.#poses.sits : away ? this.#poses.away : this.#poses.here;
    if (texture !== undefined) for (const sprite of [this.#body, this.#cast]) {
      sprite.texture = texture;
      const size = MAN.size / texture.width;
      sprite.scale.set(left && !sits ? -size : size, size);
    }
    this.#man.position.set(feet.x, feet.y + (at.floor === 'down' ? BELOW : 0));
    this.#body.y = -hop;
    // Breathing is all he does while he stands.
    if (still && !motion.calm) this.#body.scale.y *= 1 + 0.008 * Math.sin(this.#age * 1.9);
    const lamp = inRoom(LAMP), dx = feet.x - lamp.x, dy = feet.y - lamp.y, near = at.floor === 'down' ? Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy * 2.5) / 230) : 0;
    this.#body.tint = at.floor === 'up' ? 0xaab2d6 : blend(0x595a78, 0xffd9a4, near);
    this.#foot.alpha = 0.55;
    // Downstairs there is one lamp, and he stands in its way.
    this.#cast.visible = at.floor === 'down' && !sits && high === 0;
    this.#cast.alpha = 0.15 + 0.4 * near;
    this.#cast.rotation = Math.atan2(dy, dx) + Math.PI / 2;
    this.#cast.scale.y *= 1.25;
  }

  #shine(p: number, plays: boolean, dt: number): void {
    const live = motion.calm ? 0 : 1, up = 1 - p, lamp = inRoom(LAMP, LAMP.high), low = BELOW;
    if (up > 0.02) {
      // The night comes in at the windows, and there is dust in it.
      for (let n = 0; n < MOTES; n += 1) {
        const drift = this.#age * live * (0.012 + (n % 5) * 0.003), k = (n * 0.377 + drift) % 1, at = { x: -3 + 3.4 * ((n * 0.618) % 1), y: -2.6 + 4.6 * ((n * 0.271 + drift * 0.4) % 1) }, spot = inRoom(at, 0.3 + 2.4 * (1 - k));
        this.#lights.spot(spot.x, spot.y, 3.4, 0xbfd0ff, 0.55 * up * Math.sin(k * Math.PI));
      }
      const door = inRoom({ x: 2.05, y: 3.2 }, 1.1), stairs = inRoom({ x: 1.4, y: -2.6 }, -1);
      this.#lights.spot(door.x, door.y, 150, 0xffa850, 0.2 * up);
      this.#lights.spot(stairs.x, stairs.y, 170, 0xff9a40, (0.3 + 0.05 * live * Math.sin(this.#age * 7) * Math.sin(this.#age * 2.3)) * up);
      // Somebody was in the middle of a cup of tea.
      this.#steams += dt;
      if (this.#steams > 0.55 && live === 1 && up === 1 && this.#age > DAWN) { this.#steams = 0; const tea = inRoom(TEA, TEA.high); this.#effects.puff(tea.x, tea.y, 9, 1.8); }
    }
    if (p < 0.02) return;
    const flicker = 1 + 0.05 * live * Math.sin(this.#age * 9) * Math.sin(this.#age * 3.1);
    this.#lights.spot(lamp.x, lamp.y + low, 74, 0xffd890, 0.7 * p * flicker);
    this.#lights.spot(lamp.x, lamp.y + low + 20, 330, 0xff9a3a, 0.2 * p * flicker);
    if (!plays) return;
    const spool = inRoom(SPOOL, SPOOL.high), beat = 0.6 + 0.4 * live * Math.sin(this.#age * 5);
    this.#lights.spot(spool.x, spool.y + low, 34, 0xff6a30, 0.8 * beat);
    for (let n = 0; n < 3; n += 1) { const turn = this.#age * 2.4 * live + n * 2.09; this.#lights.spot(spool.x + Math.cos(turn) * 6, spool.y + low + Math.sin(turn) * 3.6, 5, 0xffe0a0, 0.9); }
  }

  destroy(): void { this.#app.stage.removeChild(this.#view); this.#view.destroy({ children: true }); }
}
