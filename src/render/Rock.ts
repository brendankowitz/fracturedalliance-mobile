/** A whole rock with what stands on it, small enough to fly past or into. Board.ts draws the one that is played on. */
import { Container, Sprite, Texture, type Renderer } from 'pixi.js';
import { CRATERS, ground, type Point } from '@game/board';
import { inPicture } from '@game/raid';
import { beltRock } from '@game/belt';
import { pieceOf } from '@game/pieces';
import type { Building, Colony, GameState } from '@game/state';
import { isLate, place, seamArt, type Art } from './art';
import { Bells, firesOf } from './Bells';
import { gunOf, headOf, pointHead, type Gun } from './guns';
import { Shards } from './Shards';

/** The picture of the ground of a rock. The courthouse and the harbour stand on their own, whoever holds them, and a rock that joined ours still looks like whoever brought it. */
export function landOf(state: GameState, { rock, owner }: Colony): string {
  const who = pieceOf(state, rock)?.who ?? owner;
  return isHarbour(state, rock) ? 'harbour' : who === 'us' ? 'home' : isTribunal(state, rock) ? 'tribunal' : `rival-${who}`;
}
export const isTribunal = (state: GameState, rock: number): boolean => beltRock(state, rock)?.look === 'map-tribunal';
export const isHarbour = (state: GameState, rock: number): boolean => beltRock(state, rock)?.look === 'map-harbour';

interface Stood { readonly view: Container; readonly body: Sprite; readonly gun: Gun | undefined; readonly head: Sprite | null; readonly at: Point; recoil: number }

export class RockPicture {
  readonly view = new Container();
  readonly #art: Art;
  readonly #ground: Sprite;
  readonly #bells: Bells;
  readonly #things = new Container({ sortableChildren: true });
  readonly #holes = new Map<number, Sprite>();
  #dug = -1;
  readonly #stood = new Map<number, Stood>();
  readonly #seams: { readonly sprite: Sprite; readonly at: Point }[] = [];
  /** Its pieces, once it has been broken. */
  shards: Shards | null = null;

  constructor(art: Art, colony: Colony, look: string) {
    this.#art = art;
    this.#bells = new Bells(art);
    this.#ground = place(new Sprite(look === 'home' ? art.still(look) : Texture.EMPTY), 'home');
    if (look !== 'home') this.#later(this.#ground, look, 'home');
    this.view.addChild(this.#ground, this.#things);
    // The harbour has no buildings to look at but its own.
    this.#things.visible = look !== 'harbour';
    // Only Anvil has bells.
    if (colony.rock === 0) this.view.addChildAt(this.#bells.view, 1);
    colony.site.seams.forEach((seam, cell) => {
      if (seam === null || colony.buildings.some((b) => b.cell === cell)) return;
      const name = seamArt(seam), sprite = place(new Sprite(art.still(name)), name), p = inPicture(ground(cell));
      sprite.position.set(p.x, p.y);
      sprite.zIndex = p.y * 10;
      this.#things.addChild(sprite);
      this.#seams.push({ sprite, at: p });
    });
  }

  /** The pieces it would come apart in, for whoever makes their pictures ahead of time. */
  split(renderer: Renderer): Shards {
    const shards = new Shards(this.#art, renderer, this.#ground.texture);
    this.#dug = this.#holes.size;
    if (this.#dug > 0) shards.dig([...this.#holes.values()].map(({ x, y }) => ({ x, y })));
    return shards;
  }
  /** Takes it apart. It looks the same until its pieces are told to go. */
  shatter(shards: Shards): void {
    this.shards = shards;
    shards.pose(0, 0, 0);
    this.view.addChildAt(shards.view, 0);
    this.#ground.visible = false;
    for (const hole of this.#holes.values()) hole.destroy();
    this.#holes.clear();
  }
  /** Whether its picture is here. Nothing can be cut out of it before. */
  get laid(): boolean { return this.ground !== Texture.EMPTY; }
  /** The ground alone, for whoever wants to draw on it. */
  get ground(): Texture { return this.#ground.texture; }

  #later(sprite: Sprite, name: string, size = name): void {
    this.#art.later(name).then((texture) => { if (!sprite.destroyed) { sprite.texture = texture; place(sprite, size); } }, () => undefined);
  }
  #raise(b: Building): Stood {
    const view = new Container(), at = inPicture(ground(b.cell)), gun = gunOf(b.kind), name = gun?.base ?? b.kind;
    const body = new Sprite();
    if (isLate(name)) this.#later(body, name); else { body.texture = this.#art.still(name); place(body, name); }
    const head = gun === undefined ? null : headOf(gun);
    view.position.set(at.x, at.y);
    view.zIndex = at.y * 10 + 1;
    view.addChild(body);
    if (head !== null) view.addChild(head);
    this.#things.addChild(view);
    return { view, body, gun, head, at, recoil: 0 };
  }
  /** A gun on it has fired, and kicks back. */
  fired(building: number): void { const stood = this.#stood.get(building); if (stood !== undefined) stood.recoil = 1; }

  /** `push` is how hard the engines burn: 0 is off, 1 the usual, and more is too much. Returns where it smokes. */
  update(colony: Colony, dt: number, push = 0, heat: Readonly<Record<number, number>> = {}): Point[] {
    const alive = new Set(colony.buildings.map((b) => b.id));
    for (const [id, stood] of this.#stood) {
      if (alive.has(id)) continue;
      stood.view.destroy({ children: true });
      this.#stood.delete(id);
    }
    const craters = colony.site.craters.filter((cell) => !CRATERS.includes(cell)), { shards } = this;
    if (shards !== null && craters.length !== this.#dug) { this.#dug = craters.length; shards.dig(craters.map((cell) => inPicture(ground(cell)))); }
    for (const cell of shards === null ? craters : []) {
      if (this.#holes.has(cell)) continue;
      const hole = new Sprite(), p = inPicture(ground(cell));
      hole.position.set(p.x, p.y);
      this.view.addChildAt(hole, this.view.children.length - 1);
      this.#later(hole, 'crater-new');
      this.#holes.set(cell, hole);
    }
    shards?.prepare();
    const put = (view: Container, at: Point): Point => {
      if (shards === null) return at;
      const p = shards.carry(at);
      view.position.set(p.x, p.y);
      view.rotation = p.turn;
      return p;
    };
    for (const { sprite, at } of this.#seams) put(sprite, at);
    const smoking = colony.rock === 0 ? this.#bells.burn(firesOf(colony, push, heat), dt) : [];
    for (const b of colony.buildings) {
      const stood = this.#stood.get(b.id) ?? this.#raise(b);
      this.#stood.set(b.id, stood);
      const p = put(stood.view, stood.at);
      stood.body.tint = b.hurt ? 0x8d7468 : b.on ? 0xffffff : 0x8f94a6;
      if (stood.head !== null && stood.gun !== undefined) {
        stood.recoil = Math.max(0, stood.recoil - dt * 9);
        pointHead(stood.head, this.#art, stood.gun, b.aim, stood.recoil);
        stood.head.tint = stood.body.tint;
      }
      if (b.hurt) smoking.push({ x: p.x, y: p.y - 18 });
    }
    return smoking;
  }
  /** Where everything on it stands now. */
  get spots(): ReadonlyMap<number, Point> { return new Map([...this.#stood].map(([id, { view: { x, y } }]) => [id, { x, y }])); }
}
