/** A whole rock with what stands on it, small enough to fly past or into. Board.ts draws the one that is played on. */
import { Container, Sprite, Texture } from 'pixi.js';
import { CRATERS, ground, type Point } from '@game/board';
import { inPicture } from '@game/raid';
import type { Building, Colony } from '@game/state';
import { place } from './Board';
import { frameFor, seamArt, TURNING, type Art } from './art';
import { Bells, firesOf } from './Bells';

interface Stood { readonly view: Container; readonly body: Sprite; readonly head: Sprite | null; readonly at: Point }

export class RockPicture {
  readonly view = new Container();
  readonly #art: Art;
  readonly #ground: Sprite;
  readonly #bells: Bells;
  readonly #things = new Container({ sortableChildren: true });
  readonly #holes = new Map<number, Sprite>();
  readonly #stood = new Map<number, Stood>();

  constructor(art: Art, colony: Colony, look: string) {
    this.#art = art;
    this.#bells = new Bells(art);
    this.#ground = place(new Sprite(look === 'home' ? art.still(look) : Texture.EMPTY), 'home');
    if (look !== 'home') this.#later(this.#ground, look, 'home');
    this.view.addChild(this.#ground, this.#things);
    // Only Anvil has bells.
    if (colony.rock === 0) this.view.addChildAt(this.#bells.view, 1);
    colony.site.seams.forEach((seam, cell) => {
      if (seam === null || colony.buildings.some((b) => b.cell === cell)) return;
      const name = seamArt(seam), sprite = place(new Sprite(art.still(name)), name), p = inPicture(ground(cell));
      sprite.position.set(p.x, p.y);
      sprite.zIndex = p.y * 10;
      this.#things.addChild(sprite);
    });
  }

  #later(sprite: Sprite, name: string, size = name): void {
    this.#art.later(name).then((texture) => { if (!sprite.destroyed) { sprite.texture = texture; place(sprite, size); } }, () => undefined);
  }
  #raise(b: Building): Stood {
    const view = new Container(), at = inPicture(ground(b.cell)), name = b.kind === 'turret' ? 'turret_base' : b.kind;
    const body = new Sprite();
    if (name === 'engine') this.#later(body, name); else { body.texture = this.#art.still(name); place(body, name); }
    let head: Sprite | null = null;
    if (b.kind === 'turret') {
      const size = TURNING.turret;
      head = new Sprite(this.#art.turning('turret')[0] ?? Texture.EMPTY);
      head.anchor.set(size.x / size.width, size.y / size.height);
      head.width = size.width;
      head.height = size.height;
    }
    view.position.set(at.x, at.y);
    view.zIndex = at.y * 10 + 1;
    view.addChild(body);
    if (head !== null) view.addChild(head);
    this.#things.addChild(view);
    return { view, body, head, at };
  }

  /** `push` is how hard the engines burn: 0 is off, 1 the usual, and more is too much. Returns where it smokes. */
  update(colony: Colony, dt: number, push = 0, heat: Readonly<Record<number, number>> = {}): Point[] {
    const alive = new Set(colony.buildings.map((b) => b.id));
    for (const [id, stood] of this.#stood) {
      if (alive.has(id)) continue;
      stood.view.destroy({ children: true });
      this.#stood.delete(id);
    }
    for (const cell of colony.site.craters) {
      if (CRATERS.includes(cell) || this.#holes.has(cell)) continue;
      const hole = new Sprite(), p = inPicture(ground(cell));
      hole.position.set(p.x, p.y);
      this.view.addChildAt(hole, this.view.children.length - 1);
      this.#later(hole, 'crater-new');
      this.#holes.set(cell, hole);
    }
    const smoking = colony.rock === 0 ? this.#bells.burn(firesOf(colony, push, heat), dt) : [];
    for (const b of colony.buildings) {
      const stood = this.#stood.get(b.id) ?? this.#raise(b);
      this.#stood.set(b.id, stood);
      stood.body.tint = b.hurt ? 0x8d7468 : b.on ? 0xffffff : 0x8f94a6;
      if (stood.head !== null) {
        stood.head.texture = this.#art.turning('turret')[frameFor(b.aim)] ?? stood.head.texture;
        stood.head.tint = stood.body.tint;
      }
      if (b.hurt) smoking.push({ x: stood.at.x, y: stood.at.y - 18 });
    }
    return smoking;
  }
  /** Where everything on it stands. */
  get spots(): Point[] { return [...this.#stood.values()].map(({ at }) => at); }
}
