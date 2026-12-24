/** Flying Anvil itself, engines burning. Not built yet: nothing that can be played shows it. */
import { Container, type Application } from 'pixi.js';
import type { Scene } from './scene';

/** What the player holds over it, or null for nothing. */
export type BurnLook = null;

export class Burn implements Scene<BurnLook> {
  readonly #app: Application;
  readonly #view = new Container();

  constructor(app: Application) {
    this.#app = app;
    app.stage.addChild(this.#view);
  }
  resize(): void { /* Nothing to fit yet. */ }
  events(): void { /* Nothing to show yet. */ }
  draw(): void { /* Nothing to draw yet. */ }
  destroy(): void { this.#app.stage.removeChild(this.#view); this.#view.destroy({ children: true }); }
}
