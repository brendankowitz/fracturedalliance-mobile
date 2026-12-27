/** Bringing two rocks together, for as long as it takes. */
import type { Application } from 'pixi.js';
import { colonyAt, type GameState } from '@game/state';
import type { Art } from '../art';
import type { Scene } from '../scene';
import { Meeting, type Noise } from './Meeting';

/** What the player holds over it: nothing. Where the thumb is belongs to the run. */
export type JoiningLook = null;

export class Joining implements Scene<JoiningLook> {
  readonly #app: Application;
  readonly #art: Art;
  #meeting: Meeting | null = null;
  #room = { top: 0, bottom: 0 };
  readonly #noises: Noise[] = [];

  constructor(app: Application, art: Art) { this.#app = app; this.#art = art; }
  resize(top: number, bottom: number): void {
    this.#room = { top, bottom };
    this.#meeting?.resize(top, bottom);
  }
  /** Whatever happens here is seen in the run itself. */
  events(): void { return; }
  draw(state: GameState, _rock: number, _look: JoiningLook, part: number): void {
    const { run } = state.joining, [ours] = state.rocks, theirs = run === null ? undefined : colonyAt(state, run.rock);
    // The last picture stays until the rock view is up.
    if (run === null || theirs === undefined) return;
    if (this.#meeting === null) {
      this.#meeting = new Meeting(this.#app, this.#art, run, { ours, theirs });
      this.#meeting.resize(this.#room.top, this.#room.bottom);
    }
    this.#noises.push(...this.#meeting.update(run, { ours, theirs }, part));
  }
  /** What has begun to be heard since it was last asked. */
  heard(): readonly Noise[] { return this.#noises.splice(0); }
  destroy(): void { this.#meeting?.destroy(); }
}
