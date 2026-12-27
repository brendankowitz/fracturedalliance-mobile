/** Everything that lies beside the rock on the screen: the other parts of a place that is made of several, and the harbour once we are there. */
import { Container } from 'pixi.js';
import type { Point } from '@game/board';
import { besideHarbour } from '@game/harbour';
import { placeOf, type Piece } from '@game/pieces';
import { colonyAt, type GameState } from '@game/state';
import type { Art } from '../art';
import { dim, DUSK, Gloom, isDark } from '../gloom';
import { landOf, RockPicture } from '../Rock';
import { BESIDE, Harbour, harbourOf, NIGHT } from './Harbour';
import { Joint } from './Joint';

interface Near { readonly rock: number; readonly picture: RockPicture; readonly gloom: Gloom }

export class Beside {
  /** Behind the rock on the screen, right on its ground, and in front of everything on it. */
  readonly behind = new Container();
  readonly between = new Container();
  readonly before = new Container();
  /** The harbour, while we lie at its gate. */
  readonly #harbour: Harbour | null = null;
  readonly #near: Near[] = [];
  readonly #joints: { readonly piece: Piece; readonly joint: Joint }[] = [];

  /** `dock` is false for a picture that has the harbour in it already. */
  constructor(art: Art, state: GameState, rock: number, dock = true) {
    const { pieces } = state.joining, here = placeOf(state, rock) ?? { x: 0, y: 0 }, seen = ({ x, y }: Point): Point => ({ x: x - here.x, y: y - here.y });
    // Whatever lies lower on the screen is nearer to us.
    const all = [{ rock: 0, at: { x: 0, y: 0 } }, ...pieces].filter((one) => one.rock !== rock).sort((a, b) => a.at.y - b.at.y);
    if (dock && besideHarbour(state)) {
      const { x, y } = seen(BESIDE);
      this.#harbour = new Harbour(art);
      this.#harbour.view.position.set(x, y);
      this.behind.addChild(this.#harbour.view);
    }
    const joint = (piece: Piece, on: Container): void => {
      const laid = new Joint(art, piece.how, piece.at), { x, y } = seen({ x: 0, y: 0 });
      laid.view.position.set(x, y);
      on.addChild(laid.view);
      this.#joints.push({ piece, joint: laid });
    };
    for (const { rock: other, at } of all) {
      const colony = colonyAt(state, other);
      if (colony === undefined) continue;
      const picture = new RockPicture(art, colony, landOf(state, colony)), { x, y } = seen(at);
      picture.view.position.set(x, y);
      (at.y < here.y ? this.behind : this.before).addChild(picture.view);
      this.#near.push({ rock: other, picture, gloom: new Gloom(isDark(state, colony)) });
      if (other === 0) for (const piece of pieces) joint(piece, this.before);
    }
    if (rock === 0) for (const piece of pieces) joint(piece, this.between);
  }
  /** One of them has a gun with this id, or none has. */
  fired(building: number): void { for (const { picture } of this.#near) picture.fired(building); }
  /** `part` is how far it is to the next tick. */
  update(state: GameState, part: number, dt: number): void {
    this.#harbour?.update(harbourOf(state), NIGHT, dt);
    for (const { rock, picture, gloom } of this.#near) {
      const colony = colonyAt(state, rock);
      if (colony === undefined) continue;
      picture.update(colony, dt);
      picture.view.tint = dim(DUSK.ground, gloom.update(isDark(state, colony), dt));
    }
    for (const { piece, joint } of this.#joints) {
      joint.carry(piece.carts, state.tick + part);
      joint.update(dt);
    }
  }
  destroy(): void { for (const view of [this.behind, this.between, this.before]) view.destroy({ children: true }); }
}
