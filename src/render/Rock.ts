/** A whole rock with what stands on it, small enough to fly past or into. Board.ts draws the one that is played on. */
import { Container, Sprite, Texture } from 'pixi.js';
import { COMMAND_CELL, CRATERS, SIZE, column, ground, row, type Point } from '@game/board';
import { inPicture } from '@game/raid';
import { type Building, type Colony } from '@game/state';
import { place } from './Board';
import { frameFor, seamArt, TURNING, type Art } from './art';

interface Bell { readonly view: Container; readonly flame: Sprite; readonly glow: Sprite; readonly body: Sprite; readonly mouth: Point }
interface Stood { readonly view: Container; readonly body: Sprite; readonly head: Sprite | null; readonly bell: Bell | null }

/** Where the bell of an engine hangs: over the edge its cell is on. */
export function bellAt(cell: number): Point {
  const p = inPicture(ground(cell)), right = column(cell) === SIZE - 1, left = row(cell) === SIZE - 1;
  return right && left ? { x: p.x, y: p.y + 62 } : { x: p.x + (right ? 22 : -22), y: p.y + 44 };
}

export class RockPicture {
  readonly view = new Container();
  readonly #art: Art;
  readonly #ground: Sprite;
  readonly #bells = new Container();
  readonly #things = new Container({ sortableChildren: true });
  readonly #holes = new Map<number, Sprite>();
  readonly #stood = new Map<number, Stood>();
  #age = 0;

  constructor(art: Art, colony: Colony, look: string) {
    this.#art = art;
    this.#ground = place(new Sprite(look === 'home' ? art.still(look) : Texture.EMPTY), 'home');
    if (look !== 'home') art.later(look).then((texture) => { if (!this.#ground.destroyed) { this.#ground.texture = texture; place(this.#ground, 'home'); } }, () => undefined);
    this.view.addChild(this.#ground, this.#bells, this.#things);
    colony.site.seams.forEach((seam, cell) => {
      if (seam === null || colony.buildings.some((b) => b.cell === cell)) return;
      const name = seamArt(seam), sprite = place(new Sprite(art.still(name)), name), p = inPicture(ground(cell));
      sprite.position.set(p.x, p.y);
      sprite.zIndex = p.y * 10;
      this.#things.addChild(sprite);
    });
  }

  #raise(b: Building): Stood {
    const view = new Container(), p = inPicture(ground(b.cell)), name = b.kind === 'turret' ? 'turret_base' : b.kind;
    const body = place(new Sprite(name === 'engine' ? Texture.EMPTY : this.#art.still(name)), name);
    if (name === 'engine') this.#later(body, name);
    let head: Sprite | null = null;
    if (b.kind === 'turret') {
      const size = TURNING.turret;
      head = new Sprite(this.#art.turning('turret')[0] ?? Texture.EMPTY);
      head.anchor.set(size.x / size.width, size.y / size.height);
      head.width = size.width;
      head.height = size.height;
    }
    view.position.set(p.x, p.y);
    view.zIndex = p.y * 10 + (b.cell === COMMAND_CELL ? 2 : 1);
    view.addChild(body);
    if (head !== null) view.addChild(head);
    this.#things.addChild(view);
    return { view, body, head, bell: b.kind === 'engine' ? this.#hang(b.cell) : null };
  }
  #later(sprite: Sprite, name: string): void {
    this.#art.later(name).then((texture) => { if (!sprite.destroyed) { sprite.texture = texture; place(sprite, name); } }, () => undefined);
  }
  #hang(cell: number): Bell {
    const view = new Container(), at = bellAt(cell), body = place(new Sprite(), 'bell'), flame = new Sprite(this.#art.flame[0]), glow = new Sprite(this.#art.glow), mouth = { x: at.x, y: at.y + 57 };
    this.#later(body, 'bell');
    flame.anchor.set(0.5, 0.04);
    glow.anchor.set(0.5);
    flame.blendMode = glow.blendMode = 'add';
    flame.position.set(0, 54);
    glow.position.set(0, 60);
    glow.tint = 0xff7a2a;
    view.position.set(at.x, at.y);
    view.addChild(glow, flame, body);
    this.#bells.addChild(view);
    return { view, flame, glow, body, mouth };
  }

  /** `push` is how hard the engines burn: 0 is off, 1 the usual, and more is too much. `heat` tells how hot each one is. */
  update(colony: Colony, dt: number, push = 0, heat: Readonly<Record<number, number>> = {}): void {
    this.#age += dt;
    const alive = new Set(colony.buildings.map((b) => b.id));
    for (const [id, stood] of this.#stood) {
      if (alive.has(id)) continue;
      stood.view.destroy({ children: true });
      stood.bell?.view.destroy({ children: true });
      this.#stood.delete(id);
    }
    for (const cell of colony.site.craters) {
      if (CRATERS.includes(cell) || this.#holes.has(cell)) continue;
      const hole = new Sprite(), p = inPicture(ground(cell));
      hole.position.set(p.x, p.y);
      this.view.addChildAt(hole, 1);
      this.#later(hole, 'crater-new');
      this.#holes.set(cell, hole);
    }
    for (const b of colony.buildings) {
      const stood = this.#stood.get(b.id) ?? this.#raise(b);
      this.#stood.set(b.id, stood);
      stood.body.tint = b.hurt ? 0x8d7468 : b.on ? 0xffffff : 0x8f94a6;
      if (stood.head !== null) {
        stood.head.texture = this.#art.turning('turret')[frameFor(b.aim)] ?? stood.head.texture;
        stood.head.tint = stood.body.tint;
      }
      if (stood.bell !== null) this.#burn(stood.bell, b.id, b.on ? push : 0, heat[b.id] ?? 0);
    }
  }
  #burn({ flame, glow, body }: Bell, id: number, push: number, heat: number): void {
    const beat = 0.92 + 0.08 * Math.sin(this.#age * 23 + id * 2), cough = heat > 0.75 && Math.sin(this.#age * 31 + id) > 0.55 ? 0.45 : 1;
    flame.visible = glow.visible = push > 0;
    flame.texture = this.#art.flame[Math.floor(this.#age * 18 + id * 3) % 8] ?? flame.texture;
    flame.width = 74 + 16 * push;
    flame.height = 190 * push * beat * cough;
    glow.width = glow.height = (150 + 70 * push) * beat;
    glow.alpha = Math.min(0.9, 0.55 * push * cough);
    // Steel goes red as it gets too hot.
    const cool = Math.round(255 * (1 - 0.68 * heat));
    body.tint = (0xff << 16) | (Math.round(255 * (1 - 0.45 * heat)) << 8) | cool;
  }
  /** Where the hot engines are, for smoke. */
  hot(heat: Readonly<Record<number, number>>, from: number): Point[] {
    return [...this.#stood].flatMap(([id, { bell }]) => (bell !== null && (heat[id] ?? 0) > from ? [bell.mouth] : []));
  }
}
