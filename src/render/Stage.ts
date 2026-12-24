/** The one canvas of the game, and whichever scene is on it. */
import 'pixi.js/unsafe-eval';
import { Application, loadTextures, type TextureSource } from 'pixi.js';
import { loadArt, type Art, type Turning } from './art';
import type { GameState } from '@game/state';
import { Barrage, type BarrageLook } from './Barrage';
import { Board, type Look } from './Board';
import { Burn, type BurnLook } from './Burn';
import { Flight, type Way } from './Flight';
import { BeltMap, type MapLook } from './Map';
import { neededFor } from './needed';
import type { Scene } from './scene';

// Plain image elements load everywhere, whatever a page's security policy says about workers and fetches.
if (loadTextures.config !== undefined) { loadTextures.config.preferWorkers = false; loadTextures.config.preferCreateImageBitmap = false; }

/** One class to a scene, each in its own file. The flight to a new place stands apart, because no contract is running. */
const SCENES = { board: Board, map: BeltMap, barrage: Barrage, burn: Burn } as const;
export type SceneName = keyof typeof SCENES;
export type Scenes = { readonly [Name in SceneName]: InstanceType<(typeof SCENES)[Name]> };
/** What the player holds over each scene. */
export interface Looks { board: Look; map: MapLook; barrage: BarrageLook; burn: BurnLook }

/** The name of a turning sheet, or of a row of pictures. */
export type Sheet = Turning | 'trail' | 'fire';

export class Stage {
  readonly #app: Application;
  readonly #art: Art;
  /** Which scene is up, for whoever asks to change it. */
  shown: SceneName | null = null;
  scene: Scene<Looks[SceneName]> | null = null;
  flight: Flight | null = null;
  #room = { top: 0, bottom: 0 };
  readonly #warmed = new Set<TextureSource>();

  private constructor(app: Application, art: Art) {
    this.#app = app;
    this.#art = art;
    app.renderer.on('resize', () => { this.#fit(); });
  }

  static async create(host: HTMLElement, progress: (done: number) => void): Promise<Stage> {
    const app = new Application();
    await app.init({
      resizeTo: host, background: 0x05060d, antialias: true, autoDensity: true, preference: 'webgl',
      // Past 2 the eye gains nothing and the phone gets hot.
      resolution: Math.min(2, window.devicePixelRatio),
    });
    let art: Art;
    // Every try makes a canvas of its own, and a phone has only a few to give.
    try { art = await loadArt(progress); } catch (error) { app.destroy(); throw error; }
    app.canvas.setAttribute('aria-hidden', 'true');
    host.appendChild(app.canvas);
    return new Stage(app, art);
  }

  /** Passes on the real seconds since the last frame, however many. Pixi's own delta stops at a tenth of one. */
  onFrame(frame: (seconds: number) => void): void {
    this.#app.ticker.add((ticker) => { frame(ticker.elapsedMS / 1000); });
  }
  /** Says when the phone takes the graphics away, and when they are back. Pixi has rebuilt the picture by then. */
  onGraphics(change: (lost: boolean) => void): void {
    this.#app.canvas.addEventListener('webglcontextlost', () => { change(true); });
    this.#app.canvas.addEventListener('webglcontextrestored', () => { change(false); });
  }
  /** Fetches whatever this game may need for a fight, long before there is one, and gives it to the graphics chip one sheet a frame, so that no battle starts with a hitch or without its ships. */
  warm(state: GameState): void {
    for (const [first] of neededFor(state, this.#art)) if (first !== undefined && this.#ready(first.source)) return;
  }
  /** The same for one sheet. Returns whether it is here. */
  have(sheet: Sheet): boolean {
    const [first] = sheet === 'trail' || sheet === 'fire' ? this.#art.strip(sheet, 8) : this.#art.turning(sheet);
    if (first !== undefined) this.#ready(first.source);
    return first !== undefined;
  }
  /** Returns false when the graphics chip had it already. */
  #ready(source: TextureSource): boolean {
    if (this.#warmed.has(source)) return false;
    this.#warmed.add(source);
    // It would otherwise be thrown out again after a quiet minute.
    source.autoGarbageCollect = false;
    this.#app.renderer.texture.initSource(source);
    return true;
  }
  /** Always starts the scene afresh. */
  show(name: SceneName): void {
    this.clear();
    this.shown = name;
    this.scene = new SCENES[name](this.#app, this.#art);
    this.#fit();
  }
  showFlight(way: Way): void { this.clear(); this.flight = new Flight(this.#app, this.#art, way); }
  clear(): void {
    this.flight?.destroy();
    this.scene?.destroy();
    this.flight = this.scene = this.shown = null;
  }
  /** How much of the top and bottom the panels cover. */
  leave(top: number, bottom: number): void {
    if (top === this.#room.top && bottom === this.#room.bottom) return;
    this.#room = { top, bottom };
    this.#fit();
  }
  #fit(): void { this.scene?.resize(this.#room.top, this.#room.bottom); this.flight?.resize(); }
}
