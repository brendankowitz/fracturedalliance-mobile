/** The other parts of a place that is made of several rocks, seen from the one that is on the screen. */
import { Container } from 'pixi.js';
import type { Point } from '@game/board';
import { colonyAt, type GameState } from '@game/state';
import type { Art } from '../art';
import { dim, DUSK, Gloom, isDark } from '../gloom';
import { RockPicture } from '../Rock';
import { Joint } from './Joint';
import { placeOf, type Piece } from './pieces';

interface Near { readonly rock: number; readonly picture: RockPicture; readonly gloom: Gloom }

export class Beside {
  /** Behind the rock on the screen, right on its ground, and in front of everything on it. */
  readonly behind = new Container();
  readonly between = new Container();
  readonly before = new Container();
  readonly #near: Near[] = [];
  readonly #joints: { readonly piece: Piece; readonly joint: Joint }[] = [];

  constructor(art: Art, state: GameState, rock: number, pieces: readonly Piece[]) {
    const here = placeOf(rock) ?? { x: 0, y: 0 }, seen = ({ x, y }: Point): Point => ({ x: x - here.x, y: y - here.y });
    // Whatever lies lower on the screen is nearer to us.
    const all = [{ rock: 0, at: { x: 0, y: 0 }, look: 'home' }, ...pieces].filter((one) => one.rock !== rock).sort((a, b) => a.at.y - b.at.y);
    const joint = (piece: Piece, on: Container): void => {
      const laid = new Joint(art, piece.mood, piece.at), { x, y } = seen({ x: 0, y: 0 });
      laid.view.position.set(x, y);
      on.addChild(laid.view);
      this.#joints.push({ piece, joint: laid });
    };
    for (const { rock: other, at, look } of all) {
      const colony = colonyAt(state, other);
      if (colony === undefined) continue;
      const picture = new RockPicture(art, colony, look), { x, y } = seen(at);
      picture.view.position.set(x, y);
      (at.y < here.y ? this.behind : this.before).addChild(picture.view);
      this.#near.push({ rock: other, picture, gloom: new Gloom(isDark(colony)) });
      if (other === 0) for (const piece of pieces) joint(piece, this.before);
    }
    if (rock === 0) for (const piece of pieces) joint(piece, this.between);
  }
  update(state: GameState, dt: number): void {
    for (const { rock, picture, gloom } of this.#near) {
      const colony = colonyAt(state, rock);
      if (colony === undefined) continue;
      picture.update(colony, dt);
      picture.view.tint = dim(DUSK.ground, gloom.update(isDark(colony), dt));
    }
    for (const { piece, joint } of this.#joints) {
      for (const ore of piece.sent.splice(0)) joint.send(ore);
      joint.update(dt);
    }
  }
  destroy(): void { for (const view of [this.behind, this.between, this.before]) view.destroy({ children: true }); }
}
