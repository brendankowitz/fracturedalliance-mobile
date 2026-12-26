/** The other half of a place made of two rocks, seen from the one that is on the screen. */
import { Container } from 'pixi.js';
import type { Point } from '@game/board';
import type { Ore } from '@game/content';
import { colonyAt, type GameState } from '@game/state';
import type { Art } from '../art';
import { RockPicture } from '../Rock';
import { Joint } from './Joint';
import type { Mood } from './model';

export interface Joined {
  readonly rock: number;
  readonly mood: Mood;
  /** Where the middle of it lies from the middle of Anvil. */
  readonly at: Point;
  readonly look: string;
  /** Crates that set out since the last frame. */
  readonly sent: Ore[];
}
/** Only ever set by the trial. The game knows nothing of joined rocks, and its saves have no word for them. */
export const joined: { now: Joined | null } = { now: null };
/** From the rock on the screen to the other one, or null when they do not lie together. */
export function wayBetween(from: number, to: number): Point | null {
  const { now } = joined;
  return now === null ? null : from === 0 && to === now.rock ? now.at : from === now.rock && to === 0 ? { x: -now.at.x, y: -now.at.y } : null;
}

export class Beside {
  /** Behind the rock on the screen, right on its ground, and in front of everything on it. */
  readonly behind = new Container();
  readonly between = new Container();
  readonly before = new Container();
  readonly #rock: number;
  readonly #joined: Joined;
  readonly #picture: RockPicture | null;
  readonly #joint: Joint;

  constructor(art: Art, state: GameState, rock: number, now: Joined) {
    this.#joined = now;
    const home = rock === 0, colony = colonyAt(state, home ? now.rock : 0), { x, y } = now.at;
    this.#rock = colony?.rock ?? 0;
    this.#picture = colony === undefined ? null : new RockPicture(art, colony, home ? now.look : 'home');
    this.#joint = new Joint(art, now.mood, now.at);
    // Anvil always lies nearer to us than the other one.
    if (this.#picture !== null) { this.#picture.view.position.set(home ? x : -x, home ? y : -y); (home ? this.behind : this.before).addChild(this.#picture.view); }
    if (!home) this.#joint.view.position.set(-x, -y);
    (home ? this.between : this.before).addChild(this.#joint.view);
  }
  update(state: GameState, dt: number): void {
    const colony = colonyAt(state, this.#rock);
    if (colony !== undefined) this.#picture?.update(colony, dt);
    for (const ore of this.#joined.sent.splice(0)) this.#joint.send(ore);
    this.#joint.update(dt);
  }
  destroy(): void { for (const view of [this.behind, this.between, this.before]) view.destroy({ children: true }); }
}
