/** The one canvas of the game, and whichever scene is on it. */
import 'pixi.js/unsafe-eval';
import { Application, loadTextures, Texture, WebGLRenderer, type Sprite, type TextureSource } from 'pixi.js';
import { loadArt, type Art, type Turning } from './art';
import type { GameState } from '@game/state';
import { Barrage, type BarrageLook } from './Barrage';
import { Board, type Look } from './Board';
import { Burn, type BurnLook } from './Burn';
import type { EndingId } from '../story/endings';
import { Finale } from './Finale';
import { Flight, type Way } from './Flight';
import { Dock, type DockLook } from './joining/Dock';
import { Line, type LineLook } from './joining/Line';
import { Joining, type JoiningLook } from './joining/Joining';
import { BeltMap, type MapLook } from './Map';
import { neededFor, type Needed } from './needed';
import { Pace } from './pace';
import type { Scene } from './scene';
import { veil } from './scenes/tell';

export { postcard } from './Postcard';

// Plain image elements load everywhere, whatever a page's security policy says about workers and fetches.
if (loadTextures.config !== undefined) { loadTextures.config.preferWorkers = false; loadTextures.config.preferCreateImageBitmap = false; }

/** Past 2 the eye gains nothing and the phone gets hot. */
const FINEST = 2;
/** Pixi waits for whole milliseconds, so that asking for 30 on a screen of 60 would give 20. */
const HALF = 32;
/** Seconds in which a picture comes out of the dark. */
const DAWNS = 0.7;
/** How often to draw: every frame, half as often to spare the battery, or not at all. */
export type Haste = 'full' | 'half' | 'none';

/** A picture of its own that is no part of the game, such as a trial. It is made by whoever shows it. */
export interface Guest { resize(top: number, bottom: number): void; update(dt: number): void; /** The graphics were gone, and with them every picture that was made here and not loaded. */ restored(): void; destroy(): void }

/** One class to a scene, each in its own file. The flight to a new place and the last picture stand apart, because no contract is running. */
const SCENES = { board: Board, map: BeltMap, barrage: Barrage, burn: Burn, joining: Joining, dock: Dock, line: Line } as const;
export type SceneName = keyof typeof SCENES;
export type Scenes = { readonly [Name in SceneName]: InstanceType<(typeof SCENES)[Name]> };
/** What the player holds over each scene. */
export interface Looks { board: Look; map: MapLook; barrage: BarrageLook; burn: BurnLook; joining: JoiningLook; dock: DockLook; line: LineLook | null }

/** The name of a turning sheet, or of a row of pictures. The silo is a row of one. */
export type Sheet = Turning | 'trail' | 'fire' | 'silo';

export class Stage {
  readonly #app: Application;
  readonly #art: Art;
  /** Which scene is up, for whoever asks to change it. */
  shown: SceneName | null = null;
  scene: Scene<Looks[SceneName]> | null = null;
  flight: Flight | null = null;
  finale: Finale | null = null;
  guest: Guest | null = null;
  #room = { top: 0, bottom: 0 };
  readonly #pace = new Pace();
  #veil: Sprite | null = null;
  /** How dark it still is, from 1. */
  #dark = 0;
  #haste: Haste = 'full';
  /** The sheets that were asked about, and whether the graphics chip is to have them. */
  readonly #warmed = new Map<TextureSource, boolean>();

  private constructor(app: Application, art: Art) {
    this.#app = app;
    this.#art = art;
    app.renderer.on('resize', () => { this.#fit(); });
  }

  static async create(host: HTMLElement, progress: (done: number) => void): Promise<Stage> {
    const app = new Application();
    await app.init({
      resizeTo: host, background: 0x05060d, antialias: true, autoDensity: true, preference: 'webgl', resolution: Math.min(FINEST, window.devicePixelRatio),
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
    this.#app.ticker.add(({ elapsedMS }) => {
      const fineness = this.#haste === 'full' ? this.#pace.frame(elapsedMS) : null;
      // The canvas is empty after this, and is drawn again before anybody sees it: Pixi draws at the end of this same frame.
      if (fineness !== null) { const { renderer, screen } = this.#app; renderer.resize(screen.width, screen.height, Math.min(FINEST, window.devicePixelRatio) * fineness); }
      frame(elapsedMS / 1000);
      this.#lift(elapsedMS / 1000);
    });
  }
  /** Drawing at half speed goes on with everything else at its usual pace, because every frame says how long it took. */
  hurry(haste: Haste): void {
    if (haste === this.#haste) return;
    this.#haste = haste;
    this.#pace.rest();
    const { ticker } = this.#app;
    ticker.maxFPS = haste === 'half' ? HALF : 0;
    if (haste === 'none') ticker.stop(); else ticker.start();
  }
  /** Says when the phone takes the graphics away, and when they are back. Pixi has rebuilt the picture by then. */
  onGraphics(change: (lost: boolean) => void): void {
    this.#app.canvas.addEventListener('webglcontextlost', () => { change(true); });
    this.#app.canvas.addEventListener('webglcontextrestored', () => {
      // Pixi lays pictures ready in as many places as the chip has, but only clears its notes on the first 16. A building whose
      // picture was in a later one would be a black block, as it is on a full rock.
      const { renderer } = this.#app;
      if (renderer instanceof WebGLRenderer) for (let unit = 0; unit < renderer.limits.maxTextures; unit += 1) { renderer.texture.bind(Texture.EMPTY, unit); renderer.texture.bind(Texture.WHITE, unit); }
      this.guest?.restored();
      change(false);
    });
  }
  /** Fetches whatever this game may need for a fight, long before there is one, and gives what is soon to be seen to the graphics chip, one sheet a frame, so that no battle starts with a hitch or without its ships. */
  warm(state: GameState): void {
    this.#keep(neededFor(state, this.#art));
  }
  /** The same for the show behind the title: these sheets and no others, until it asks for the next ones. Returns whether all of them are here and ready. */
  hold(sheets: readonly Sheet[]): boolean {
    return this.#keep(sheets.map((sheet) => ({ frames: sheet === 'trail' || sheet === 'fire' || sheet === 'silo' ? this.#art.strip(sheet, sheet === 'silo' ? 1 : 8) : this.#art.turning(sheet), soon: true })));
  }
  /** Gives one sheet to the chip, and lets go of all that are not wanted any more. Returns whether there was nothing left to wait for. */
  #keep(needed: readonly Needed[]): boolean {
    const wanted = new Set(needed.map(({ frames }) => frames[0]?.source));
    // A hull that was lost, or the silos of the last contract. Pixi throws them out when nobody has drawn them for a while.
    for (const [source, soon] of this.#warmed) if (soon && !wanted.has(source)) { this.#warmed.delete(source); source.autoGarbageCollect = true; }
    for (const { frames, soon } of needed) {
      const source = frames[0]?.source;
      if (source === undefined || this.#warmed.get(source) === soon) continue;
      this.#warmed.set(source, soon);
      // It would otherwise be thrown out again after a quiet minute.
      source.autoGarbageCollect = !soon;
      // If it is on the screen after all, the next frame brings it back.
      if (!soon) { source.unload(); continue; }
      this.#app.renderer.texture.initSource(source);
      return false;
    }
    return !wanted.has(undefined);
  }
  /** Always starts the scene afresh. */
  show(name: SceneName): void {
    this.clear();
    this.shown = name;
    this.scene = new SCENES[name](this.#app, this.#art);
    this.#fit();
  }
  showFlight(way: Way): void { this.clear(); this.flight = new Flight(this.#app, this.#art, way); }
  showFinale(how: EndingId): void { this.clear(); this.finale = new Finale(this.#app, this.#art, how); this.#fit(); }
  showGuest(make: (app: Application, art: Art) => Guest): void { this.clear(); this.guest = make(this.#app, this.#art); this.#fit(); }
  /** Lets what is up now come out of the dark, after a scene that ended in it. */
  dawn(): void { this.#dark = 1; this.#veil ??= veil(); this.#app.stage.addChild(this.#veil); this.#lift(0); }
  #lift(seconds: number): void {
    const sheet = this.#veil;
    if (sheet === null || this.#dark === 0) return;
    this.#dark = Math.max(0, this.#dark - Math.min(0.1, seconds) / DAWNS);
    const { width, height } = this.#app.screen;
    sheet.width = width; sheet.height = height;
    sheet.alpha = this.#dark;
    if (this.#dark === 0) this.#app.stage.removeChild(sheet);
  }
  /** Fetches pictures that are soon to be seen. Whoever shows them sees to it if they do not come. */
  bring(names: readonly string[]): void { for (const name of names) this.#art.later(name).catch(() => undefined); }
  clear(): void {
    this.flight?.destroy();
    this.finale?.destroy();
    this.scene?.destroy();
    this.guest?.destroy();
    this.guest = this.flight = this.finale = this.scene = this.shown = null;
  }
  /** How much of the top and bottom the panels cover. */
  leave(top: number, bottom: number): void {
    if (top === this.#room.top && bottom === this.#room.bottom) return;
    this.#room = { top, bottom };
    this.#fit();
  }
  #fit(): void { this.scene?.resize(this.#room.top, this.#room.bottom); this.flight?.resize(); this.finale?.resize(this.#room.top, this.#room.bottom); this.guest?.resize(this.#room.top, this.#room.bottom); }
}
