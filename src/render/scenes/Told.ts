/** Shows one short scene of the story: out of the dark, once through, and back into the dark. It is drawn live, and stands still whenever nobody draws it. */
import { Container, Sprite, type Application } from 'pixi.js';
import type { Art } from '../art';
import { motion } from '../motion';
import { TELLINGS } from './tellings';
import { veil, type Heard, type Picture, type SceneId, type Telling } from './tell';

export class Told {
  /** Seconds since it began, or null while its pictures are still on their way. */
  age: number | null = null;
  /** One of its pictures did not come, and so it cannot be shown. */
  failed = false;
  readonly #app: Application;
  readonly #telling: Telling;
  readonly #hear: (sound: Heard) => void;
  readonly #view = new Container();
  readonly #sky = new Sprite();
  readonly #world = new Container();
  readonly #veil = veil();
  #picture: Picture | null = null;
  #far = 0;

  constructor(app: Application, art: Art, id: SceneId, hear: (sound: Heard) => void) {
    this.#app = app;
    this.#telling = TELLINGS[id];
    this.#hear = hear;
    this.#view.addChild(this.#sky, this.#world, this.#veil);
    app.stage.addChild(this.#view);
    this.resize();
    Promise.all(this.#telling.needs.map((name) => art.later(name))).then(() => {
      if (this.#view.destroyed) return;
      this.#picture = this.#telling.draw(art);
      this.#sky.texture = art.still(this.#picture.sky);
      this.#world.addChild(this.#picture.view);
      this.resize();
      // It has begun only once its first picture is there: one that cannot be drawn has failed.
      this.#show(0);
      this.age = 0;
    }).catch((error: unknown) => { console.error(error); this.failed = true; });
  }
  get done(): boolean { return this.age !== null && this.age >= this.#telling.seconds; }

  resize(): void {
    const { width, height } = this.#app.screen, cover = Math.max(width / 390, height / 844), middle = height * (this.#picture?.middle ?? 0.5);
    this.#sky.width = 390 * cover; this.#sky.height = 844 * cover; this.#sky.x = (width - this.#sky.width) / 2;
    this.#veil.width = width; this.#veil.height = height;
    this.#world.scale.set(width / 390);
    this.#world.position.set(width / 2, middle);
    this.#far = middle / (width / 390);
  }
  update(dt: number): void {
    const before = this.age, { seconds, sounds } = this.#telling;
    if (before === null) return;
    const age = Math.min(seconds, before + dt);
    this.age = age;
    this.#show(age);
    for (const sound of sounds) if (sound.at > before && sound.at <= age) this.#hear(sound);
  }
  #show(age: number): void {
    const picture = this.#picture, { seconds, dawns, fades } = this.#telling;
    if (picture === null) return;
    this.#sky.tint = picture.draw(age, motion.calm, this.#far);
    this.#veil.alpha = Math.max(1 - age / dawns, fades === 0 ? 0 : 1 - (seconds - age) / fades, 0);
    this.#veil.visible = this.#veil.alpha > 0;
  }
  /** Everything here was loaded, and is brought back with the graphics. */
  restored(): void { /* Nothing was made here. */ }
  destroy(): void { this.#picture?.destroy(); this.#app.stage.removeChild(this.#view); this.#view.destroy({ children: true }); }
}
