/** The one canvas of the game, and whichever scene is on it. */
import 'pixi.js/unsafe-eval';
import { Application, loadTextures } from 'pixi.js';
import { loadArt, type Art } from './art';
import { Board } from './Board';
import { Flight } from './Flight';

// Plain image elements load everywhere, whatever a page's security policy says about workers and fetches.
if (loadTextures.config !== undefined) { loadTextures.config.preferWorkers = false; loadTextures.config.preferCreateImageBitmap = false; }

export class Stage {
  readonly #app: Application;
  readonly #art: Art;
  board: Board | null = null;
  flight: Flight | null = null;
  #room = { top: 0, bottom: 0 };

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
  showBoard(): Board {
    this.clear();
    this.board = new Board(this.#app, this.#art);
    this.#fit();
    return this.board;
  }
  showFlight(): Flight { this.clear(); this.flight = new Flight(this.#app, this.#art); return this.flight; }
  clear(): void {
    this.flight?.destroy();
    this.board?.destroy();
    this.flight = this.board = null;
  }
  /** How much of the top and bottom the panels cover. */
  leave(top: number, bottom: number): void {
    if (top === this.#room.top && bottom === this.#room.bottom) return;
    this.#room = { top, bottom };
    this.#fit();
  }
  #fit(): void { this.board?.resize(this.#room.top, this.#room.bottom); this.flight?.resize(); }
}
