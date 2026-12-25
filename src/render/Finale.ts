/** The last picture of a charter, one for each way to end it. It moves slowly and goes on for as long as it is looked at. */
import { Container, Graphics, Sprite, type Application } from 'pixi.js';
import { cellOf, ground, TAU, type Point } from '@game/board';
import { inPicture } from '@game/raid';
import type { EndingId } from '../story/endings';
import { place, TURNING, type Art, type Turning } from './art';
import { Lights } from './Lights';
import { motion } from './motion';
import { cutOut, SHARDS } from './Shards';
import { Turned } from './Turned';

/** One of the three pictures. Its middle is at 0, 0, and what matters fits in 390 by 470. */
interface Picture { readonly view: Container; readonly sky: string; readonly shade: number; update(age: number, dt: number): void; /** Throws away the pictures that were made only for this one. */ destroy?(): void }
/** From 0 to 1 between two moments, gently at both ends. */
const ease = (age: number, from: number, to: number): number => { const p = Math.max(0, Math.min(1, (age - from) / (to - from))); return p * p * (3 - 2 * p); };
/** Anything between 0 and 1 that is always the same for the same number. */
const chance = (n: number): number => { const far = Math.sin(n * 127.1 + 311.7) * 43758.5453; return far - Math.floor(far); };
const rock = (art: Art, name: string, scale: number, things: readonly (readonly [string, number, number])[] = []): Container => {
  const view = new Container(), land = place(new Sprite(art.still('home')), 'home');
  if (name !== 'home') art.later(name).then((texture) => { if (!land.destroyed) land.texture = texture; }, () => undefined);
  view.addChild(land);
  for (const [kind, x, y] of things) { const sprite = place(new Sprite(art.still(kind)), kind), p = inPicture(ground(cellOf(x, y))); sprite.position.set(p.x, p.y); view.addChild(sprite); }
  view.scale.set(scale);
  return view;
};

/** Two rocks that were, seen from the ship that the crew left on: they went up like a sunrise. */
function sunrise(app: Application, art: Art): Picture {
  const view = new Container(), behind = new Lights(art.glow), front = new Lights(art.glow), sun = { x: 34, y: -46 }, pieces: { readonly view: Sprite; readonly out: Point; readonly spin: number; readonly far: number }[] = [];
  const debris = new Container(), cuts: Sprite['texture'][] = [], ship = new Turned(art, 'hauler', 1.05);
  const shatter = (texture: Sprite['texture'], from: Point, scale: number, far: number, lean: number): void => {
    for (const { shape, middle, out, spin } of SHARDS) {
      const whole = new Container();
      whole.addChild(place(new Sprite(texture), 'home'));
      const piece = cutOut(app.renderer, whole, shape), c = Math.cos(lean), s = Math.sin(lean);
      whole.destroy({ children: true });
      cuts.push(piece.texture);
      piece.pivot.set((middle.x - piece.x) * piece.texture.width / Math.max(1, piece.width), (middle.y - piece.y) * piece.texture.height / Math.max(1, piece.height));
      piece.scale.set(piece.scale.x * scale, piece.scale.y * scale);
      piece.position.set(from.x, from.y);
      // Lit from behind, they are nearly black.
      piece.tint = 0x6a4a44;
      debris.addChild(piece);
      pieces.push({ view: piece, out: { x: out.x * c - out.y * s, y: out.x * s + out.y * c }, spin, far });
    }
  };
  shatter(art.still('home'), { x: sun.x - 26, y: sun.y + 40 }, 0.3, 112, 0.5);
  art.later('tribunal').then((texture) => { if (!debris.destroyed) shatter(texture, { x: sun.x + 14, y: sun.y - 26 }, 0.4, 132, -0.3); }, () => undefined);
  const from = pieces.map((p) => ({ x: p.view.x, y: p.view.y }));
  view.addChild(behind.view, debris, front.view, ship.view);
  return {
    view, sky: 'sky-tribunal', shade: 0,
    destroy() { for (const texture of cuts) texture.destroy(true); },
    update(age) {
      const up = ease(age, 0, 2.2), calm = motion.calm, breath = calm ? 1 : 1 + 0.03 * Math.sin(age * 0.7), open = calm ? 1 : 1 - Math.exp(-age / 5);
      behind.begin();
      for (let n = 0; n < 14; n += 1) {
        const turn = (n / 14) * TAU + (calm ? 0 : age * 0.012) + chance(n) * 0.3, long = (150 + chance(n + 9) * 200) * up;
        behind.beam(sun, { x: sun.x + Math.cos(turn) * long, y: sun.y + Math.sin(turn) * long }, 26 + chance(n + 40) * 34, 0xffb35a, 0.3);
      }
      behind.spot(sun.x, sun.y, 760 * up * breath, 0xc8481c, 0.55);
      behind.spot(sun.x, sun.y, 430 * up * breath, 0xff8a34, 0.8);
      behind.spot(sun.x, sun.y, 210 * up * breath, 0xffe0a4, 1);
      behind.beam({ x: sun.x - 330 * up, y: sun.y + 6 }, { x: sun.x + 330 * up, y: sun.y - 6 }, 34, 0xffa04a, 0.65);
      behind.end();
      pieces.forEach((piece, n) => {
        const start = from[n] ?? { x: piece.view.x, y: piece.view.y };
        from[n] = start;
        const far = piece.far * (0.25 + 0.75 * open) * (0.8 + chance(n) * 0.5);
        piece.view.position.set(start.x + piece.out.x * far, start.y + piece.out.y * far);
        piece.view.rotation = piece.spin * (0.25 + (calm ? 0.3 : Math.min(age, 90) * 0.02));
      });
      front.begin();
      // The first flash, and then a thousand sparks that take their time.
      if (!calm) front.spot(sun.x, sun.y, 1500, 0xfff0d0, Math.max(0, 1 - age / 1.6));
      for (let n = 0; n < 70; n += 1) {
        const turn = chance(n + 3) * TAU, far = (30 + chance(n + 77) * 250) * (0.3 + 0.7 * open) + (calm ? 0 : Math.min(age, 60) * 0.6), blink = calm ? 0.7 : 0.6 + 0.4 * Math.sin(age * (0.6 + chance(n)) + n);
        front.spot(sun.x + Math.cos(turn) * far, sun.y + Math.sin(turn) * far * 0.8, 3 + chance(n + 200) * 6, n % 3 === 0 ? 0xfff0c8 : 0xffa24a, blink * 0.85);
      }
      front.end();
      const sway = calm ? 0 : Math.sin(age * 0.5) * 3;
      ship.pose(-104 - (calm ? 20 : Math.min(age, 40)) * 0.25, 150 + sway, 2.35);
      ship.body.tint = 0xc89a86;
    },
  };
}

const GUESTS: readonly { readonly ship: Turning; readonly from: Point; readonly to: Point; readonly lamp: number }[] = [
  { ship: 'raider', from: { x: -330, y: -250 }, to: { x: -138, y: -150 }, lamp: 0xff8a7a }, { ship: 'odo', from: { x: 340, y: -210 }, to: { x: 142, y: -128 }, lamp: 0x7ff0d4 },
  { ship: 'grund', from: { x: 350, y: 240 }, to: { x: 134, y: 142 }, lamp: 0xffd36a }, { ship: 'hauler', from: { x: -350, y: 260 }, to: { x: -128, y: 150 }, lamp: 0x9db4ff },
];
/** Everybody within reach of a mast made of a drill and some cutlery. All over the belt, somebody puts a lamp in the window. */
function everybody(art: Art): Picture {
  const view = new Container(), rings = new Graphics(), far = new Lights(art.glow), near = new Lights(art.glow), mast = new Graphics();
  const anvil = rock(art, 'home', 0.5, [['habitat', 1, 1], ['life', 3, 1], ['command', 2, 2], ['habitat', 1, 3], ['habitat', 3, 3]]), ships = GUESTS.map(({ ship }) => new Turned(art, ship, 0.74)), foot = { x: 2, y: -86 }, top = { x: 2, y: -194 };
  for (const side of [-1, 1]) mast.moveTo(foot.x + side * 11, foot.y).lineTo(top.x, top.y).stroke({ color: 0xc9cfdc, width: 2.4 });
  for (let n = 1; n < 6; n += 1) { const p = n / 6, wide = 11 * (1 - p), y = foot.y + (top.y - foot.y) * p; mast.moveTo(foot.x - wide, y).lineTo(foot.x + wide * 0.8, y - 15).stroke({ color: 0x9aa3b8, width: 1.4 }); }
  // The cutlery.
  mast.moveTo(-14, -170).lineTo(18, -176).stroke({ color: 0xe8edf8, width: 2.2 }).moveTo(-10, -156).lineTo(14, -152).stroke({ color: 0xe8edf8, width: 1.8 });
  view.addChild(far.view, rings, anvil, mast, near.view, ...ships.map((ship) => ship.view));
  return {
    view, sky: 'sky-home', shade: 0.12,
    update(age) {
      const { calm } = motion;
      rings.clear();
      for (let n = 0; n < 5; n += 1) {
        const p = calm ? (n + 0.6) / 5 : ((age / 6 + n / 5) % 1), wide = 16 + p * 420;
        if (calm || age / 6 + n / 5 > 1 || p < age / 6) rings.ellipse(top.x, top.y, wide, wide * 0.72).stroke({ color: 0x7ff0d4, width: 2.4 - p * 1.4, alpha: (1 - p) * 0.55 });
      }
      far.begin();
      far.spot(0, 6, 430, 0xffb86a, 0.3 * ease(age, 0.5, 5));
      for (let n = 0; n < 46; n += 1) {
        const x = (chance(n) - 0.5) * 400, y = (chance(n + 60) - 0.55) * 640, away = Math.hypot(x - top.x, y - top.y), on = calm ? 1 : ease(age, 1 + away / 62, 1.6 + away / 62);
        far.spot(x, y, 13, 0xffc877, on * (0.6 + 0.25 * Math.sin(n + (calm ? 0 : age * 1.3))));
        far.spot(x, y, 3.6, 0xfff6de, on);
      }
      far.end();
      anvil.y = calm ? 0 : Math.sin(age * 0.6) * 2;
      mast.y = anvil.y;
      near.begin();
      // A lamp in every window.
      for (const [n, sprite] of anvil.children.slice(1).entries()) near.spot(sprite.x * 0.5, sprite.y * 0.5 + anvil.y - 8, 34, 0xffc877, 0.55 * (calm ? 1 : ease(age, 1 + n * 0.7, 2 + n * 0.7)));
      near.spot(top.x, top.y + anvil.y, calm ? 30 : 26 + 12 * Math.sin(age * 3), 0xff6a5a, 0.95);
      near.spot(top.x, top.y + anvil.y, 7, 0xffffff, 1);
      ships.forEach((ship, n) => {
        const guest = GUESTS[n];
        if (guest === undefined) return;
        const p = calm ? 1 : ease(age, 0.8 + n * 1.1, 6.5 + n * 1.1), sway = calm ? 0 : Math.sin(age * 0.8 + n * 1.7) * 3 * p, x = guest.from.x + (guest.to.x - guest.from.x) * p, y = guest.from.y + (guest.to.y - guest.from.y) * p + sway;
        ship.pose(x, y, Math.atan2(-guest.to.y - 20, -guest.to.x));
        ship.burn(near, 0.9 * (1 - p), 0);
        // They leave a lamp on, as one does.
        near.spot(x, y, 78, guest.lamp, 0.3 * p);
      });
      near.end();
    },
  };
}

/** Helion's ship, lit like a shop, and a rock with one lamp left on. */
function sold(art: Art): Picture {
  const view = new Container(), back = new Lights(art.glow), front = new Lights(art.glow), anvil = rock(art, 'home', 0.42, [['habitat', 1, 1], ['command', 2, 2], ['habitat', 3, 3]]), giant = TURNING.helion;
  const ship = new Turned(art, 'helion', 1.9), lamp = { x: -72, y: 128 };
  anvil.position.set(lamp.x - 2, lamp.y + 24);
  for (const child of anvil.children) if (child instanceof Sprite) child.tint = 0x3d4a6c;
  view.addChild(back.view, ship.view, anvil, front.view);
  return {
    view, sky: 'sky-war', shade: 0.42,
    update(age) {
      const { calm } = motion, away = calm ? 0.3 : ease(age, 2, 26), x = 74 + away * 34, y = -118 - away * 44, bright = ease(age, 0, 1.6);
      back.begin();
      back.spot(x, y, 520, 0x6aa8ff, 0.42 * bright);
      back.spot(x, y, 270, 0xdcecff, 0.55 * bright);
      // Its searchlights look for whatever else there is to buy.
      for (let n = 0; n < 3; n += 1) {
        const turn = 2.05 + (n - 1) * 0.36 + (calm ? 0 : Math.sin(age * 0.35 + n * 2) * 0.09);
        back.beam({ x, y }, { x: x + Math.cos(turn) * 330, y: y + Math.sin(turn) * 330 }, 58, 0xbfdcff, 0.26 * bright);
      }
      back.end();
      ship.view.scale.set(1 - away * 0.22);
      ship.pose(x, y, -0.62);
      anvil.y = lamp.y + 24 + (calm ? 0 : Math.sin(age * 0.5) * 1.5);
      front.begin();
      ship.burn(front, 0.35 + away * 0.5, calm ? 0 : Math.sin(age * 21) * 0.06);
      for (const side of [-1, 1]) front.spot(x + side * giant.width * 0.34, y + side * 14, calm ? 22 : 18 + 8 * Math.max(0, Math.sin(age * 2 + side)), 0xffffff, 0.9);
      // The money comes down like snow, and lies there.
      for (let n = 0; n < 34; n += 1) {
        const p = calm ? chance(n) : (age * (0.035 + chance(n) * 0.03) + chance(n + 11)) % 1, sway = Math.sin(p * 9 + n) * 9;
        front.spot(x - 20 + (lamp.x - x + 20) * p + sway + (chance(n + 5) - 0.5) * 130 * p, y + 44 + (lamp.y - y - 40) * p, 5 + chance(n + 90) * 4, 0xffcf6a, 0.75 * bright * Math.min(1, p * 6) * Math.min(1, (1 - p) * 5));
      }
      const glow = calm ? 1 : 0.9 + 0.1 * Math.sin(age * 1.7), at = { x: anvil.x - 4, y: anvil.y - 14 };
      front.spot(at.x, at.y, 74 * glow, 0xff9a3c, 0.6);
      front.spot(at.x, at.y, 13, 0xffe6b0, 1);
      front.end();
    },
  };
}

export class Finale {
  readonly #app: Application;
  readonly #view = new Container();
  readonly #sky: Sprite;
  readonly #shade = new Graphics();
  readonly #world = new Container();
  readonly #picture: Picture;
  #age = 0;

  constructor(app: Application, art: Art, how: EndingId) {
    this.#app = app;
    this.#picture = how === 'ram' ? sunrise(app, art) : how === 'tell' ? everybody(art) : sold(art);
    this.#sky = new Sprite(art.still('sky-home'));
    art.later(this.#picture.sky).then((texture) => { if (!this.#sky.destroyed) this.#sky.texture = texture; }, () => undefined);
    this.#world.addChild(this.#picture.view);
    this.#view.addChild(this.#sky, this.#shade, this.#world);
    app.stage.addChild(this.#view);
  }
  /** Keeps the picture above whatever is written under it. */
  resize(top: number, bottom: number): void {
    const { width, height } = this.#app.screen, cover = Math.max(width / 390, height / 844), free = Math.max(200, height - top - bottom);
    this.#sky.width = 390 * cover; this.#sky.height = 844 * cover; this.#sky.x = (width - this.#sky.width) / 2;
    this.#shade.clear().rect(0, 0, width, height).fill({ color: 0x05060d, alpha: this.#picture.shade });
    this.#world.scale.set(Math.min(width / 390, free / 470));
    this.#world.position.set(width / 2, top + free / 2);
  }
  update(dt: number): void { this.#age += dt; this.#picture.update(this.#age, dt); }
  destroy(): void { this.#app.stage.removeChild(this.#view); this.#view.destroy({ children: true }); this.#picture.destroy?.(); }
}
