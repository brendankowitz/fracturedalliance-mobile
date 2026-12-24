/** Two rocks meeting: light runs in cracks across theirs, it comes apart with its buildings still on it, and dust hides what is left until it settles. */
import { Container, Graphics, Rectangle, Sprite, Texture, type Renderer } from 'pixi.js';
import { FLAT, TAU, type Point } from '@game/board';
import { slice, type Art } from './art';
import type { Effects } from './Effects';
import type { RockPicture } from './Rock';

/** Seconds after they touch: when it breaks, when the dust is thickest, and when it is nearly gone. */
export const BREAKS = 1.05;
const THICK = 4.1, CLEAR = 6.2;
/** What a rock's picture may fill, buildings and all, about the middle of its board. */
const FRAME = { x: -260, y: -250, wide: 520, high: 620 } as const;
const frame = (): Rectangle => new Rectangle(FRAME.x, FRAME.y, FRAME.wide, FRAME.high);
/** How far out from the blow the cracks turn, and how many there are. */
const RINGS = [78, 205, 700] as const, SPOKES = 9;

/** A way from one point to another that no ruler drew. It is the same from both ends, so neighbours fit together. */
function ragged(a: Point, b: Point, seed: number, deep = 4): Point[] {
  if (deep === 0) return [a];
  const chance = Math.sin(seed * 127.1 + 311.7) * 43758.5453, lean = (chance - Math.floor(chance) - 0.5) * 0.42;
  const middle = { x: (a.x + b.x) / 2 - (b.y - a.y) * lean, y: (a.y + b.y) / 2 + (b.x - a.x) * lean };
  return [...ragged(a, middle, seed * 2 + 1, deep - 1), ...ragged(middle, b, seed * 2 + 2, deep - 1)];
}
const inside = (p: Point, shape: readonly Point[]): boolean => shape.reduce((odd, a, n) => {
  const b = shape[(n + 1) % shape.length] ?? a;
  return a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x ? !odd : odd;
}, false);

interface Plate { readonly view: Container; readonly picture: Sprite; readonly glow: Sprite; readonly alight: Sprite[]; readonly out: Point; readonly ring: number; readonly spin: number }
interface Chip { readonly sprite: Sprite; readonly way: Point; readonly size: number; readonly spin: number; readonly hot: boolean }
interface Dust { readonly sprite: Sprite; readonly from: Point; readonly way: Point; readonly size: number; readonly late: number }

/** Everything about it that is not a rock lies in `front`. The plates go into the picture of their rock itself. */
export class Breaking {
  readonly front = new Container();
  readonly plates = new Container();
  readonly #art: Art;
  readonly #renderer: Renderer;
  readonly #rock: RockPicture;
  readonly #blow: Point;
  readonly #light: Sprite;
  readonly #cracks: Sprite;
  /** What is molten inside, seen between the plates. */
  readonly #core = new Sprite();
  readonly #reveal = new Graphics();
  readonly #pieces: Plate[] = [];
  readonly #chips: Chip[] = [];
  readonly #dust: Dust[] = [];
  readonly #still: boolean;
  #fires: readonly Texture[] = [];
  #age = 0;
  #booms = 0;
  #settled = false;

  /** `blow` is where they touch, in the picture of their rock. */
  constructor(art: Art, renderer: Renderer, rock: RockPicture, blow: Point, still: boolean) {
    this.#art = art;
    this.#renderer = renderer;
    this.#rock = rock;
    this.#blow = blow;
    this.#still = still;
    this.#light = new Sprite(art.glow);
    this.#light.anchor.set(0.5);
    this.#light.blendMode = 'add';
    this.#cracks = new Sprite();
    this.#cracks.blendMode = 'add';
    this.#cut();
    this.#scatter();
    this.front.addChild(this.#light);
  }

  /** Their rock on its own, whichever way it stands now. */
  #photograph(): Texture {
    const { view } = this.#rock;
    view.visible = true;
    const texture = this.#renderer.generateTexture({ target: view, frame: frame(), resolution: 2 });
    view.visible = false;
    return texture;
  }

  /** Cuts it into plates along cracks that run out from the blow, and turn round it. */
  #cut(): void {
    const texture = this.#photograph(), { x: cx, y: cy } = this.#blow, lines = new Graphics();
    const corner = (ring: number, spoke: number): Point => {
      const k = (spoke + SPOKES) % SPOKES, turn = (k + 0.5 + 0.34 * Math.sin(k * 5.3 + ring * 2.1)) * (TAU / SPOKES) - Math.PI / 2, far = (RINGS[ring] ?? 0) * (1 + 0.24 * Math.sin(k * 3.7 + ring * 4.9));
      return { x: cx + Math.cos(turn) * far, y: cy + Math.sin(turn) * far * 0.9 };
    };
    const spokeOf = (ring: number, k: number): Point[] => ragged(ring === 0 ? this.#blow : corner(ring - 1, k), corner(ring, k), 11 + ((k + SPOKES) % SPOKES) * 7 + ring * 101);
    const arcOf = (ring: number, k: number): Point[] => ragged(corner(ring, k), corner(ring, k + 1), 501 + ((k + SPOKES) % SPOKES) * 13 + ring * 57);
    const trace = (points: readonly Point[], end: Point, wide: number): void => {
      for (const [width, color, alpha] of [[wide * 7, 0xff3a08, 0.3], [wide * 3.6, 0xff6a18, 0.75], [wide * 1.3, 0xffd890, 1]] as const) {
        points.forEach((p, n) => { if (n === 0) lines.moveTo(p.x, p.y); else lines.lineTo(p.x, p.y); });
        lines.lineTo(end.x, end.y).stroke({ color, width, alpha, join: 'round', cap: 'round' });
      }
    };
    const shapes: { readonly shape: Point[]; readonly ring: number }[] = [];
    for (let k = 0; k < SPOKES; k += 1) for (let ring = 0; ring < RINGS.length; ring += 1) {
      const back = (points: Point[], end: Point): Point[] => [...points.slice(1), end].reverse();
      const left = spokeOf(ring, k), over = arcOf(ring, k), right = spokeOf(ring, k + 1), under = ring === 0 ? [] : arcOf(ring - 1, k);
      trace(left, corner(ring, k), [4.2, 3.2, 2.2][ring] ?? 2);
      if (ring < RINGS.length - 1) trace(over, corner(ring, k + 1), 2.4);
      shapes.push({ ring, shape: [...left, ...over, ...back(right, corner(ring, k + 1)), ...(ring === 0 ? [] : back(under, corner(ring - 1, k + 1)))] });
    }
    // The light in the cracks only shows on the rock, not on space.
    const skin = new Sprite(texture), both = new Container();
    skin.position.set(FRAME.x, FRAME.y);
    lines.mask = skin;
    both.addChild(lines, skin);
    const glow = this.#renderer.generateTexture({ target: both, frame: frame(), resolution: 2 });
    both.destroy({ children: true });

    const spots = this.#rock.spots;
    for (const { shape, ring } of shapes) {
      const middle = { x: shape.reduce((sum, p) => sum + p.x, 0) / shape.length, y: shape.reduce((sum, p) => sum + p.y, 0) / shape.length };
      if (ring === 2) { middle.x = cx + (middle.x - cx) * 0.6; middle.y = cy + (middle.y - cy) * 0.6; }
      const view = new Container(), stuff = new Container(), mask = new Graphics().poly(shape).fill(0xffffff), picture = new Sprite(texture), hot = new Sprite(glow);
      picture.position.set(FRAME.x, FRAME.y);
      hot.position.set(FRAME.x, FRAME.y);
      hot.blendMode = 'add';
      stuff.addChild(picture, hot);
      stuff.mask = mask;
      view.pivot.set(middle.x, middle.y);
      view.addChild(mask, stuff);
      const alight = spots.filter((spot, n) => inside(spot, shape) && n % 5 !== 0).map((spot, n) => {
        const fire = new Sprite(n % 3 === 2 ? this.#art.glow : Texture.EMPTY);
        fire.anchor.set(0.5, n % 3 === 2 ? 0.5 : 1);
        fire.position.set(spot.x, spot.y - (n % 3 === 2 ? 16 : -2));
        if (n % 3 === 2) { fire.blendMode = 'add'; fire.tint = 0xffd890; fire.width = fire.height = 46; }
        view.addChild(fire);
        return fire;
      }).filter((_, n) => n % 3 !== 2);
      const dx = middle.x - cx, dy = middle.y - cy, far = Math.max(1, Math.sqrt(dx * dx + dy * dy));
      this.#pieces.push({ view, picture, glow: hot, alight, ring, out: { x: dx / far, y: dy / far - 0.35 }, spin: ((dx / far) * 0.5 + 0.12 * Math.sin(dx)) * (ring === 0 ? 2 : 1) });
      this.plates.addChild(view);
    }
    this.#core.texture = texture;
    this.#core.position.set(FRAME.x, FRAME.y);
    this.#core.tint = 0xff5210;
    this.plates.addChildAt(this.#core, 0);
    this.#cracks.texture = glow;
    this.#cracks.position.set(FRAME.x, FRAME.y);
    this.#cracks.mask = this.#reveal;
    this.plates.addChild(this.#cracks, this.#reveal);
    this.#art.later('fire').then((sheet) => { this.#fires = slice(sheet, 8, 1); }, () => undefined);
  }

  /** Stones and dust. What was hit goes on the way it was pushed, in fans, and only a little comes back. */
  #scatter(): void {
    const fans = [-2.75, -2.05, -1.5, -0.95, -0.35], kinds = ['pebble-wild', 'pebble-wild', 'boom'] as const;
    for (let n = 0; n < 64; n += 1) {
      const turn = (fans[n % fans.length] ?? 0) + (Math.random() - 0.5) * 0.3 + (n % 13 === 0 ? Math.PI : 0), pace = 90 + 430 * Math.random() ** 1.6, hot = kinds[n % 3] === 'boom', sprite = new Sprite(hot ? this.#art.glow : this.#art.still('pebble-wild'));
      sprite.anchor.set(0.5);
      sprite.rotation = turn;
      if (hot) { sprite.blendMode = 'add'; sprite.tint = 0xffa850; } else if (n % 4 === 0) sprite.tint = 0xffb890;
      this.front.addChild(sprite);
      this.#chips.push({ sprite, way: { x: Math.cos(turn) * pace, y: Math.sin(turn) * pace * 0.8 }, size: hot ? 9 + Math.random() * 8 : 7 + 34 * Math.random() ** 2.5, spin: (Math.random() - 0.5) * 3, hot });
    }
    for (let n = 0; n < 44; n += 1) {
      const sprite = new Sprite(this.#art.still('smoke')), turn = Math.random() * TAU, far = Math.sqrt(Math.random());
      sprite.anchor.set(0.5);
      sprite.rotation = turn;
      sprite.tint = [0xa88a78, 0x6f5f66, 0xe0a070, 0x4f4650, 0x8a7480][n % 5] ?? 0xffffff;
      this.front.addChild(sprite);
      this.#dust.push({ sprite, from: { x: Math.cos(turn) * far * 235, y: Math.sin(turn) * far * 190 - 120 }, way: { x: Math.cos(turn) * 34, y: Math.sin(turn) * 16 - 7 }, size: 110 + Math.random() * 190, late: Math.random() * 0.8 });
    }
  }

  /**
   * `at` is where they touch on the screen, `apart` how far the plates go (0 when it held, 1 when it broke), and
   * `hurry` whether the player has asked to see how it ended.
   */
  draw(since: number, dt: number, at: Point, apart: number, effects: Effects): void {
    this.#age += dt;
    const broken = Math.max(0, since - BREAKS), settled = since > THICK;
    if (settled && !this.#settled) {
      // Behind the dust, their rock as it really is now takes the place of the one that broke.
      this.#settled = true;
      const texture = this.#photograph();
      for (const { picture, alight } of this.#pieces) { picture.texture = texture; for (const fire of alight.splice(0)) fire.destroy(); }
    }
    const go = 1 - Math.exp(-broken * 0.42), grown = Math.min(1, since / BREAKS);
    this.#reveal.clear().circle(this.#blow.x, this.#blow.y, 30 + 620 * grown ** 1.7).fill(0xffffff);
    this.#cracks.visible = since < BREAKS;
    this.#cracks.alpha = 0.55 + 0.45 * Math.random();
    const ember = 0.75 + 0.2 * Math.sin(this.#age * 2.1);
    // It shines out of every gap as it opens, and goes on glowing in the wreck.
    this.#core.visible = broken > 0 && (settled ? apart > 0 : broken < 2);
    this.#core.alpha = settled ? ember : Math.max(0, 1 - broken / 2) * (0.3 + 0.7 * apart);
    for (const { view, glow, alight, out, ring, spin } of this.#pieces) {
      // A wreck stays a wreck: its plates come to rest a little way apart.
      const far = settled ? apart * ([15, 11, 9][ring] ?? 9) : go * ([210, 150, 120][ring] ?? 0) * (ring === 0 ? 0.35 + 0.65 * apart : 0.06 + 0.94 * apart);
      view.position.set(view.pivot.x + out.x * far, view.pivot.y + out.y * far);
      view.rotation = spin * (settled ? 0.05 * apart : go * 0.55 * (ring === 0 ? 1 : apart));
      glow.alpha = since < BREAKS ? 0 : settled ? ember * (0.3 + 0.7 * apart) : Math.max(0.55, 1.15 - broken * 0.2);
      alight.forEach((fire, n) => {
        fire.visible = broken > 0.15 && this.#fires.length > 0;
        fire.texture = this.#fires[Math.floor(this.#age * 12 + n * 3) % 8] ?? fire.texture;
        fire.width = 44;
        fire.height = 55;
      });
    }
    this.#glare(since, at);
    for (const { sprite, way, size, spin, hot } of this.#chips) {
      const reach = 1 - Math.exp(-broken * 0.75);
      sprite.visible = broken > 0;
      sprite.position.set(at.x + way.x * reach, at.y + way.y * reach);
      sprite.width = size * (hot ? 3.4 * (1 - reach) + 1 : 1 + reach * 0.4);
      sprite.height = size * (hot ? 1 : 1 + reach * 0.4);
      if (!hot) sprite.rotation = broken * spin;
      sprite.alpha = Math.max(0, Math.min(1, ((hot ? 3 : 5.4) - broken) / 1.6));
    }
    for (const { sprite, from, way, size, late } of this.#dust) {
      const rise = Math.max(0, Math.min(1, (since - 2.1 - late) / (THICK - 2.1 - late))), fall = Math.max(0, (since - THICK - late * 0.5) / (CLEAR - THICK));
      sprite.position.set(at.x + from.x * (0.5 + 0.5 * rise) + way.x * (rise + fall * 2.6), at.y + from.y * (0.4 + 0.6 * rise) + way.y * (rise + fall * 2));
      sprite.width = sprite.height = size * (0.5 + 0.75 * rise + 0.5 * fall);
      sprite.rotation += dt * 0.07;
      sprite.alpha = 0.95 * rise * Math.max(0, 1 - fall);
    }
    this.#booms -= dt;
    if (this.#booms <= 0 && broken > 0 && broken < 2.2) {
      this.#booms = 0.07;
      const plate = this.#pieces[Math.floor(Math.random() * this.#pieces.length)], wide = 40 + broken * 60;
      effects.boom(at.x + (plate?.out.x ?? 0) * wide, at.y + (plate?.out.y ?? 0) * wide * 1.4, 14 + Math.random() * 24);
    }
  }

  #glare(since: number, at: Point): void {
    const strong = this.#still ? 0.4 : 1, burst = since - BREAKS;
    this.#light.position.set(at.x, at.y);
    if (burst < 0) {
      // Where they touch it is already too bright to look at.
      this.#light.tint = 0xffe2b0;
      this.#light.width = 120 + 330 * (since / BREAKS) ** 2;
      this.#light.height = this.#light.width * FLAT;
      this.#light.alpha = strong * (0.7 + 0.3 * Math.random());
      return;
    }
    this.#light.tint = burst < 0.16 ? 0xffffff : 0xffa858;
    this.#light.width = this.#light.height = 560 + 1500 * Math.min(1, burst * 4);
    this.#light.alpha = strong * (burst < 0.16 ? 1 : 0.8 * Math.exp(-(burst - 0.16) * 1.1));
  }
}
