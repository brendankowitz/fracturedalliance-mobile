/** The picture of the flight in which we fetch somebody from half a boat: wreckage in the dark, a searchlight with real shadows, and one lit window. */
import { Container, Graphics, Rectangle, Sprite, Texture, type Application, type Renderer } from 'pixi.js';
import { distance, type Point } from '@game/board';
import { BEAM, BOAT, blocksOf, burstOf, DOCK, isLit, lampOf, reachOf, type Piece, type Rescue } from '@game/rescue';
import type { Art } from './art';
import { Effects } from './Effects';
import { FIGURES } from './figures';
import { Lights } from './Lights';
import { motion } from './motion';
import { cutOut, ragged } from './Shards';
import { Turned } from './Turned';

/** The pictures from tools/models/wrecks.py: how big each is, where its middle is, and for the wreckage how far out it reaches. */
const HALF = { width: 200, height: 150, x: 100, y: 78, scale: 1.5 } as const, FRAME = 120, REACH = 45;
/** On the wreck, from its middle: his window, the hatch, and the torn end. */
const WINDOW = { x: 28, y: -27, radius: 15.5 } as const, HATCH = { x: 0, y: 25 } as const, TORN = { x: -42, y: 2 } as const;
/** The light as it is drawn: a little wider than what they see by it, so that nobody is caught by light that is not there. */
const WIDE = BEAM.half + 0.045, RAYS = 56, LAMP = 0xfff0c4;
/** How much closer the picture comes at the wreck. */
const CLOSER = 0.42, CLOSER_CALM = 0.12;
const DUST = 90, FADES = 1.3, SHIP = 1.15;
const DIM = 0x8f9abc;
/** Where the first three rounds hit. The fourth is the end of it. */
const HITS = [[-34, 6], [26, -14], [-8, 12]] as const;
const mix = (a: number, b: number, p: number): number => a + (b - a) * p;
function blend(a: number, b: number, p: number): number {
  return [16, 8, 0].reduce((all, k) => all | (Math.round(mix((a >> k) & 255, (b >> k) & 255, p)) << k), 0);
}

/** A cone of light that begins at the left, soft at its sides and fading as it goes. */
function cone(): Texture {
  const canvas = document.createElement('canvas'), wide = 512, high = 160;
  canvas.width = wide;
  canvas.height = high;
  const pen = canvas.getContext('2d');
  if (pen !== null) {
    const picture = pen.createImageData(wide, high);
    for (let y = 0; y < high; y += 1) for (let x = 0; x < wide; x += 1) {
      const across = Math.abs((y + 0.5) / high * 2 - 1) * wide / (x + 0.5), far = x / wide, side = Math.max(0, 1 - across);
      const n = (y * wide + x) * 4;
      picture.data[n] = picture.data[n + 1] = picture.data[n + 2] = 255;
      picture.data[n + 3] = 255 * Math.min(1, side * 2.4) * (0.62 + 0.38 * side) * (1 - far) ** 0.8 * Math.min(1, x / 14);
    }
    pen.putImageData(picture, 0, 0);
  }
  return Texture.from(canvas);
}

/** Half a boat, for when its picture does not load: a round hull with a hatch and a window, torn off at the left. */
function standIn(renderer: Renderer): Texture {
  const hull = new Graphics().moveTo(64, 47).lineTo(112, 44).quadraticCurveTo(150, 48, 153, 78).quadraticCurveTo(150, 107, 112, 110).lineTo(66, 109).lineTo(74, 98).lineTo(60, 88).lineTo(71, 77).lineTo(59, 66).lineTo(70, 57).closePath()
    .fill(0xa8662c).stroke({ color: 0x4a2a14, width: 2 }).moveTo(88, 46).lineTo(88, 109).moveTo(137, 52).lineTo(137, 102).stroke({ color: 0x74441e, width: 1.5 })
    .circle(HALF.x + WINDOW.x / HALF.scale, HALF.y + WINDOW.y / HALF.scale, WINDOW.radius / HALF.scale + 1.5).fill(0x141824).stroke({ color: 0xd09a4c, width: 2.5 })
    .ellipse(HALF.x + HATCH.x, HALF.y + HATCH.y / HALF.scale, 10, 6).fill(0x2f6b58).stroke({ color: 0xd09a4c, width: 2 });
  const texture = renderer.generateTexture({ target: hull, frame: new Rectangle(0, 0, HALF.width, HALF.height), resolution: 2, antialias: true });
  hull.destroy();
  return texture;
}

interface Chunk { readonly view: Sprite; readonly glow: Sprite; readonly piece: Piece; light: number }

export class Adrift {
  readonly #app: Application;
  readonly #art: Art;
  readonly #view = new Container();
  readonly #sky: Sprite;
  readonly #world = new Container();
  readonly #wreckage = new Container();
  readonly #dust: Lights;
  readonly #beam: Sprite;
  readonly #cone = cone();
  readonly #shape = new Graphics();
  readonly #boat = new Container();
  readonly #hull = new Sprite();
  readonly #window = new Container();
  readonly #him = new Container();
  readonly #glass = new Graphics().circle(0, 0, WINDOW.radius).fill(0xffffff);
  /** Puts the boat there once more. */
  #half: (() => void) | null = null;
  #plain: Texture | null = null;
  #shards: { readonly view: Sprite; readonly out: Point; readonly spin: number; readonly from: Point }[] = [];
  readonly #lights: Lights;
  readonly #trail = new Graphics();
  readonly #ship: Turned;
  readonly #guard: Turned;
  readonly #marks = new Graphics();
  readonly #effects: Effects;
  readonly #veil = new Graphics();
  readonly #stick = new Graphics();
  #chunks: Chunk[] = [];
  #pieces: readonly Piece[] | null = null;
  #age = 0;
  /** Seconds since this try came out of the dark. */
  #dawn = 0;
  #cam = { y: 0, x: 0, zoom: 1 };
  #top = 0;
  #wake: (Point & { age: number })[] = [];
  #knocked = 9;
  #shots = 0;
  #fired = 9;
  #lit = 0;

  constructor(app: Application, art: Art) {
    this.#app = app;
    this.#art = art;
    this.#sky = new Sprite(art.still('sky-home'));
    this.#sky.tint = 0x7f8bb8;
    this.#dust = new Lights(art.glow);
    this.#lights = new Lights(art.glow);
    this.#effects = new Effects(art);
    this.#ship = new Turned(art, 'scout', SHIP);
    this.#guard = new Turned(art, 'contempt');
    this.#beam = new Sprite(this.#cone);
    this.#beam.anchor.set(0, 0.5);
    this.#beam.blendMode = 'add';
    this.#beam.tint = LAMP;
    this.#beam.mask = this.#shape;
    this.#hull.anchor.set(HALF.x / HALF.width, HALF.y / HALF.height);
    this.#window.position.set(WINDOW.x, WINDOW.y);
    // The window is on a round hull, and so we see it a little from the side.
    this.#window.scale.set(1, 0.93);
    this.#window.addChild(this.#him, this.#glass);
    this.#him.mask = this.#glass;
    this.#boat.position.set(BOAT.x, BOAT.y);
    this.#boat.addChild(this.#hull, this.#window);
    this.#world.addChild(this.#dust.view, this.#beam, this.#shape, this.#trail, this.#wreckage, this.#boat, this.#ship.view, this.#lights.view, this.#marks, this.#effects.view, this.#guard.view);
    this.#view.addChild(this.#sky, this.#world, this.#veil, this.#stick);
    app.stage.addChild(this.#view);
    art.later('half-boat').then((texture) => { if (!this.#view.destroyed) this.#moor(() => texture); }, () => { if (!this.#view.destroyed) this.#moor(() => standIn(app.renderer), true); });
    art.later('figure-odo_blanket').then((texture) => { if (!this.#view.destroyed) this.#board(texture); }, () => undefined);
    this.resize(0);
  }

  /** `half` gives the picture of the boat, and makes it again if it was made here. What was `made` here is ours to throw away. */
  #moor(half: () => Texture, made = false): void {
    this.#half = () => { this.#moor(half, made); };
    this.#plain?.destroy(true);
    const texture = half();
    this.#plain = made ? texture : null;
    this.#hull.texture = texture;
    this.#hull.width = HALF.width * HALF.scale;
    this.#hull.height = HALF.height * HALF.scale;
    // It is cut into five now, while nobody is steering yet, so that the end does not stutter.
    this.#cut(texture);
  }
  /** The pieces were made by the graphics chip, and go when it is taken away. */
  restored(): void { this.#half?.(); }
  #cut(texture: Texture): void {
    for (const { view } of this.#shards) view.destroy({ texture: true, textureSource: true });
    this.#shards = [];
    const middle = { x: 6, y: 0 }, ends = Array.from({ length: 5 }, (_, n) => { const turn = n * 1.2566 + 0.5; return { x: middle.x + Math.cos(turn) * 170, y: middle.y + Math.sin(turn) * 170 }; });
    ends.forEach((end, n) => {
      const next = ends[(n + 1) % 5] ?? end, whole = new Sprite(texture);
      whole.anchor.copyFrom(this.#hull.anchor);
      whole.width = this.#hull.width;
      whole.height = this.#hull.height;
      const view = cutOut(this.#app.renderer, whole, [...ragged(middle, end, 7 + n * 3), end, next, ...ragged(middle, next, 7 + ((n + 1) % 5) * 3).reverse()]);
      whole.destroy();
      const turn = n * 1.2566 + 1.13, from = { x: Math.cos(turn) * 40, y: Math.sin(turn) * 28 };
      view.pivot.set(from.x - view.x, from.y - view.y);
      view.visible = false;
      this.#shards.push({ view, from, out: { x: Math.cos(turn), y: Math.sin(turn) }, spin: (n % 2 === 0 ? 1 : -1) * (0.5 + n * 0.14) });
      this.#world.addChildAt(view, this.#world.getChildIndex(this.#boat));
    });
  }
  /** His face, from the same pieces as on a call, small and behind glass. */
  #board(sheet: Texture): void {
    const { parts } = FIGURES.odo_blanket, back = new Graphics().circle(0, 0, 40).fill(0xffc978), k = 0.085;
    this.#him.addChild(back);
    const man = new Container();
    for (const name of ['body', 'head', 'hat', 'monocle']) {
      const at = parts[name];
      if (at === undefined) continue;
      const [x, y, wide, high, sheetX, sheetY] = at, frame = sheet.frame.clone();
      frame.x += sheetX; frame.y += sheetY; frame.width = wide; frame.height = high;
      const sprite = new Sprite(new Texture({ source: sheet.source, frame }));
      sprite.position.set((x - 331) * k, (y - 365) * k);
      sprite.scale.set(k);
      man.addChild(sprite);
    }
    this.#him.addChild(man);
    this.#man = man;
  }
  #man: Container | null = null;

  /** `top` is what the panel covers. */
  resize(top: number): void {
    const { width, height } = this.#app.screen, cover = Math.max(width / 390, height / 844) * 1.12;
    this.#top = top;
    this.#sky.width = 390 * cover; this.#sky.height = 844 * cover; this.#sky.x = (width - this.#sky.width) / 2;
    this.#veil.clear().rect(0, 0, width, height).fill(0x04050b);
  }

  knock(): void { this.#knocked = 0; }

  draw(r: Rescue, dt: number, thumb: { readonly from: Point; readonly at: Point } | null): void {
    this.#age += dt;
    this.#dawn += dt;
    if (r.pieces !== this.#pieces) this.#begin(r);
    this.#look(r, dt);
    this.#shine(r, dt);
    this.#litter(r, dt);
    this.#wreck(r, dt);
    this.#fly(r, dt);
    this.#hunt(r, dt);
    this.#mark(r);
    this.#effects.update(dt);
    // Whoever was seen goes round again out of the dark.
    this.#veil.alpha = r.phase === 'lost' ? Math.min(1, Math.max(0, r.since - 0.9) * 1.4) : r.phase === 'done' ? 1 : burstOf(r) !== null ? Math.max(0, (burstOf(r) ?? 0) - 4.7) * 1.1 : Math.max(0, 1 - this.#dawn * 1.4);
    this.#thumb(thumb);
  }

  /** A new try, with the same wreckage or other. */
  #begin(r: Rescue): void {
    this.#pieces = r.pieces;
    this.#dawn = 0;
    for (const { view, glow } of this.#chunks) { view.destroy(); glow.destroy(); }
    this.#chunks = r.pieces.map((piece) => {
      const view = new Sprite(this.#art.still('pebble-wild')), glow = new Sprite(this.#art.glow), pebble = piece.kind === 'pebble';
      const fit = (): void => { view.width = view.height = pebble ? piece.r * 2.6 : piece.r * FRAME / REACH; };
      view.anchor.set(0.5);
      view.position.set(piece.x, piece.y);
      fit();
      if (!pebble) { view.visible = false; this.#art.later(`wreck-${piece.kind}`).then((texture) => { if (view.destroyed) return; view.texture = texture; view.visible = true; fit(); }, () => { view.visible = true; }); }
      // A little of the light that falls on it is thrown back.
      glow.anchor.set(0.5);
      glow.blendMode = 'add';
      glow.tint = LAMP;
      glow.width = glow.height = piece.r * 2.4;
      this.#wreckage.addChild(view, glow);
      return { view, glow, piece, light: 0 };
    });
    this.#cam = { y: r.ship.y, x: 0, zoom: 1 };
    this.#wake = [];
    this.#shots = 0;
    this.#fired = 9;
  }

  /** The picture stays with us, comes closer at the wreck, and at the end lets us go. */
  #look(r: Rescue, dt: number): void {
    const { width, height } = this.#app.screen, unit = width / 390, tall = height / unit, room = this.#top / unit;
    const close = r.phase === 'aboard' ? 1 : r.phase === 'fly' ? Math.max(0, Math.min(1, (300 - distance(r.ship, BOAT)) / 190)) : 0, soft = close * close * (3 - 2 * close);
    const zoom = 1 + (motion.calm ? CLOSER_CALM : CLOSER) * soft, k = Math.min(1, dt * 2.6), leaving = r.phase === 'away' || r.phase === 'done';
    this.#cam.zoom += (zoom - this.#cam.zoom) * Math.min(1, dt * 1.8);
    // The place in the world that is at the middle of the screen. We are low on it, lower on a short one, so that the warship is seen above us.
    const over = leaving ? BOAT.y + tall / 2 - room - 222 : mix(r.ship.y - (tall < 760 ? 0.24 : 0.2) * tall, BOAT.y + 26 - room * 0.3, soft);
    this.#cam.y += (over - this.#cam.y) * k;
    this.#world.scale.set(unit * this.#cam.zoom);
    this.#world.position.set(width / 2, height / 2 - this.#cam.y * unit * this.#cam.zoom);
    const slack = this.#sky.height - height;
    this.#sky.y = -slack * Math.max(0, Math.min(1, 1 + this.#cam.y / 1900));
  }

  /** The light, cut off behind everything that stands in it, and the dust that hangs in it. */
  #shine(r: Rescue, dt: number): void {
    const { guard } = r, lamp = lampOf(guard), blocks = blocksOf(r);
    this.#lit += ((guard.lamp ? 1 : 0) - this.#lit) * Math.min(1, dt * 7);
    this.#beam.visible = this.#shape.visible = guard.here && this.#lit > 0.02;
    if (this.#beam.visible) {
      this.#beam.position.set(lamp.x, lamp.y);
      this.#beam.rotation = guard.aim;
      this.#beam.width = BEAM.reach;
      this.#beam.height = BEAM.reach * Math.tan(WIDE) * 2;
      this.#beam.alpha = 0.62 * this.#lit;
      const edge: number[] = [lamp.x, lamp.y];
      for (let n = 0; n <= RAYS; n += 1) {
        const turn = guard.aim + (n / RAYS * 2 - 1) * (WIDE + 0.01), far = reachOf(lamp, turn, blocks);
        edge.push(lamp.x + Math.cos(turn) * far, lamp.y + Math.sin(turn) * far);
      }
      this.#shape.clear().poly(edge).fill(0xffffff);
    }
    const tall = 1000, first = this.#cam.y - tall / 2;
    this.#dust.begin();
    for (let n = 0; n < DUST; n += 1) {
      const depth = 0.75 + (n % 5) * 0.09, x = ((n * 73.7) % 430) - 215, y = first + ((((n * 131.3 - first * depth) % tall) + tall) % tall), bright = isLit(r, { x, y });
      this.#dust.spot(x, y, (bright ? 7 : 4.5) + (n % 3) * 1.5, bright ? 0xfff6da : 0xa9b8e6, bright ? 0.95 : 0.22 + (n % 4) * 0.07);
    }
    this.#dust.end();
  }

  #litter(r: Rescue, dt: number): void {
    const lamp = lampOf(r.guard);
    for (const chunk of this.#chunks) {
      const { view, glow, piece } = chunk, far = Math.max(1, distance(piece, lamp)), near = { x: piece.x + (lamp.x - piece.x) / far * piece.r * 0.86, y: piece.y + (lamp.y - piece.y) / far * piece.r * 0.86 };
      chunk.light += ((isLit(r, near) ? 1 : 0) - chunk.light) * Math.min(1, dt * 9);
      view.rotation = piece.turn + (motion.calm ? 0 : piece.spin * this.#age);
      view.tint = blend(DIM, 0xffffff, chunk.light);
      glow.position.set(near.x, near.y);
      glow.alpha = 0.34 * chunk.light;
      glow.visible = chunk.light > 0.02;
    }
  }

  /** How strongly his lamp burns: with his air, unsteadily when there is little of it left. */
  #flame(r: Rescue): number {
    const { air } = r, weak = air < 0.35 && !motion.calm ? 0.12 * Math.sin(this.#age * 11) * Math.sin(this.#age * 4.3) : 0;
    return Math.max(0, Math.min(1, 0.12 + 0.88 * air + weak));
  }
  #wreck(r: Rescue, dt: number): void {
    const since = burstOf(r), flame = this.#flame(r), left = r.phase === 'aboard' ? Math.max(0, 1 - r.since * 1.5) : r.phase === 'fly' || r.phase === 'lost' ? 1 : 0, glows = flame * left;
    this.#lights.begin();
    this.#knocked += dt;
    this.#boat.visible = since === null;
    this.#hull.tint = blend(DIM, 0xffffff, r.phase === 'away' ? Math.min(1, Math.max(0, r.since - r.back - 1)) : isLit(r, { x: BOAT.x, y: BOAT.y - 48 }) ? 1 : 0.35);
    this.#him.visible = left > 0;
    this.#him.tint = blend(0x120d0a, 0xffe2b0, glows);
    if (this.#man !== null) {
      // He looks out on one side and on the other, and leans to the glass when he knocks.
      const lean = Math.max(0, 1 - Math.abs(this.#knocked - 0.45) * 2);
      this.#man.position.set(motion.calm ? 0 : Math.sin(this.#age * 0.8) * 3 + Math.sin(this.#age * 1.9) * 1.2, 3 - lean * 1.5);
      this.#man.scale.set(1 + lean * 0.12);
    }
    if (since === null && glows > 0) {
      const x = BOAT.x + WINDOW.x, y = BOAT.y + WINDOW.y;
      this.#lights.spot(x, y, 150 * (0.55 + 0.45 * glows), 0xffb45a, 0.55 * glows);
      this.#lights.spot(x, y, 64, 0xffd68a, 0.35 * glows);
    }
    if (since === null && r.near && r.phase === 'fly') {
      // Two green lamps at the hatch, one after the other, and both when it holds.
      for (const side of [-1, 1]) {
        const on = r.holding > 0 || Math.floor(this.#age * 1.8) % 2 === (side + 1) / 2;
        this.#lights.spot(BOAT.x + HATCH.x + side * 17, BOAT.y + HATCH.y + 5, on ? 24 : 9, 0x6dffb0, on ? 0.95 : 0.4);
      }
    }
    this.#blow(r, since);
  }
  /** The guns, and what they leave of it. */
  #blow(r: Rescue, since: number | null): void {
    if (r.shots > this.#shots) {
      this.#shots = r.shots;
      this.#fired = 0;
      const hit = HITS[r.shots - 1];
      if (hit !== undefined) this.#effects.boom(BOAT.x + hit[0], BOAT.y + hit[1], 17);
      else {
        this.#effects.flash(BOAT.x, BOAT.y, motion.calm ? 260 : 460, 0xffe2b0, 0.5);
        for (const [x, y, size] of [[0, 0, 42], [-46, 10, 26], [40, -18, 28], [8, 30, 22]] as const) this.#effects.boom(BOAT.x + x, BOAT.y + y, size);
        this.#effects.ring(BOAT.x, BOAT.y, 330, 0xffc080, 0.9);
        this.#effects.debris(BOAT.x, BOAT.y, 12, 120);
      }
    }
    for (const { view, from, out, spin } of this.#shards) {
      view.visible = since !== null;
      if (since === null) continue;
      const far = 95 * (1 - Math.exp(-since * 0.9)) + since * 5;
      view.position.set(BOAT.x + from.x + out.x * far, BOAT.y + from.y + out.y * far);
      view.rotation = motion.calm ? 0 : spin * (1 - Math.exp(-since * 0.7)) * 1.6;
      view.tint = blend(0xffd0a0, 0x6f7690, Math.min(1, since * 0.8));
      const ember = Math.max(0, 1 - since / 3.6);
      this.#lights.spot(BOAT.x + from.x * 0.6 + out.x * far, BOAT.y + from.y * 0.6 + out.y * far, 60, 0xff6a20, 0.8 * ember);
    }
    if (since === null && r.phase === 'away') this.#lights.spot(BOAT.x + TORN.x, BOAT.y + TORN.y, 40, 0xff7a3a, 0.35 * (r.shots / 4));
  }

  /** Late Fee. In the dark she is only an engine and a small lamp. */
  #fly(r: Rescue, dt: number): void {
    const { ship, phase } = r, { x, y, heading, speed } = ship, push = Math.max(0, Math.min(1, speed / 90)), shown = r.lit ? 1 : 0.35;
    this.#ship.point(x, y, heading, 0.08);
    this.#ship.body.tint = blend(DIM, 0xffffff, shown);
    if (phase !== 'aboard') this.#ship.burn(this.#lights, push, motion.calm ? 0 : Math.random() * 0.2);
    const stern = { x: x - Math.cos(heading) * 22, y: y - Math.sin(heading) * 22 }, last = this.#wake[0];
    for (const drop of this.#wake) drop.age += dt;
    if (last === undefined || distance(last, stern) > 5) this.#wake.unshift({ ...stern, age: 0 });
    while ((this.#wake.at(-1)?.age ?? 0) > FADES) this.#wake.pop();
    this.#trail.clear();
    // Drops and not a line, which would show a corner at every turn.
    for (const drop of this.#wake) { const left = 1 - drop.age / FADES; this.#trail.circle(drop.x, drop.y, 0.8 + 1.8 * left).fill({ color: 0x8fd0ff, alpha: 0.3 * left }); }
    // His lamp comes over with him, and from then on there is a warm light in our cabin.
    const nose = { x: x + Math.cos(heading) * 9, y: y + Math.sin(heading) * 9 };
    if (phase === 'aboard') {
      const p = Math.max(0, Math.min(1, (r.since - 0.5) / 1.8)), q = p * p * (3 - 2 * p), from = { x: BOAT.x + WINDOW.x, y: BOAT.y + WINDOW.y }, door = { x: BOAT.x + HATCH.x, y: BOAT.y + HATCH.y };
      const at = q < 0.5 ? { x: mix(from.x, door.x, q * 2), y: mix(from.y, door.y, q * 2) } : { x: mix(door.x, nose.x, q * 2 - 1), y: mix(door.y, nose.y, q * 2 - 1) };
      if (r.since > 0.4) { this.#lights.spot(at.x, at.y, 64, 0xffb45a, 0.9); this.#lights.spot(at.x, at.y, 20, 0xfff0c8, 1); }
      if (p >= 1) this.#lights.spot(nose.x, nose.y, 46 + 40 * Math.min(1, (r.since - 2.3) * 2), 0xffc070, 0.5);
    } else if (phase === 'away' || phase === 'done') { this.#lights.spot(nose.x, nose.y, 74, 0xffb45a, 0.75); this.#lights.spot(nose.x, nose.y, 18, 0xfff0c8, 0.9); }
    else this.#lights.spot(nose.x, nose.y, 15, 0xbfe6ff, 0.7);
  }

  #hunt(r: Rescue, dt: number): void {
    const { guard } = r, { view, body } = this.#guard;
    view.visible = guard.here;
    this.#fired += dt;
    if (guard.here) {
      // She goes by in a flat curve. One picture is enough for that, and leaned over smoothly it does not rock.
      this.#guard.point(guard.x, guard.y, guard.heading, 0.5);
      body.tint = 0xb4b9d0;
      this.#guard.burn(this.#lights, r.phase === 'away' ? Math.max(0.15, 1 - (r.since - r.back) / 3.4, guard.lamp ? 0 : 1) : 0.8, motion.calm ? 0 : Math.random() * 0.15);
      const lamp = lampOf(guard);
      if (this.#lit > 0.02) { this.#lights.spot(lamp.x, lamp.y, 120, LAMP, 0.8 * this.#lit); this.#lights.spot(lamp.x, lamp.y, 34, 0xffffff, this.#lit); }
      if (this.#fired < 0.16) for (const side of [-5, 5]) this.#lights.beam({ x: lamp.x + side, y: lamp.y }, { x: BOAT.x + side * 2, y: BOAT.y }, 13, 0xff8a4a, 1 - this.#fired * 5);
    }
    this.#lights.end();
  }

  /** The knocking for whoever cannot hear it, and how nearly we have been recognised. */
  #mark(r: Rescue): void {
    const { ship } = r;
    this.#marks.clear();
    for (const at of [0, 0.2, 0.56]) {
      const p = (this.#knocked - at) / 0.7;
      if (p > 0 && p < 1 && r.phase === 'fly') this.#marks.circle(BOAT.x + WINDOW.x, BOAT.y + WINDOW.y, WINDOW.radius + 5 + p * 34).stroke({ color: 0xffd68a, width: 2.5 * (1 - p) + 0.5, alpha: 0.75 * (1 - p) });
    }
    if (r.phase === 'fly' && r.holding > 0) this.#marks.moveTo(BOAT.x + DOCK.x, BOAT.y + DOCK.y - 34).arc(BOAT.x + DOCK.x, BOAT.y + DOCK.y, 34, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, r.holding / 0.55)).stroke({ color: 0x6dffb0, width: 3, alpha: 0.9 });
    if (r.seen <= 0.01 || (r.phase !== 'fly' && r.phase !== 'lost')) return;
    const color = blend(0xffd36a, 0xff4a3a, r.seen);
    this.#marks.circle(ship.x, ship.y, 32).stroke({ color, width: 3, alpha: 0.18 });
    this.#marks.moveTo(ship.x, ship.y - 32).arc(ship.x, ship.y, 32, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * r.seen).stroke({ color, width: 3.5, alpha: r.lit || r.phase === 'lost' ? 1 : 0.55 });
  }

  /** Where the thumb went down, and how far it pushes. */
  #thumb(thumb: { readonly from: Point; readonly at: Point } | null): void {
    this.#stick.clear();
    if (thumb === null) return;
    const { from, at } = thumb;
    this.#stick.circle(from.x, from.y, 58).fill({ color: 0x9fc4ff, alpha: 0.07 }).stroke({ color: 0xbfd6ff, width: 2, alpha: 0.4 }).circle(at.x, at.y, 23).fill({ color: 0xbfd6ff, alpha: 0.3 }).stroke({ color: 0xffffff, width: 2, alpha: 0.6 });
  }

  destroy(): void {
    this.#app.stage.removeChild(this.#view);
    for (const { view } of this.#shards) view.texture.destroy(true);
    this.#view.destroy({ children: true });
    this.#cone.destroy(true);
    this.#plain?.destroy(true);
  }
}
