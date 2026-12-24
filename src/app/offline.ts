/** The page's side of the service worker: asks for it once the title is up, and says when a new version waits. */

const HOUR_MS = 3_600_000;
/** An app wrapped for a shop carries its own files, and must never get others. */
const isWrapped = (): boolean => 'Capacitor' in window;

export class Offline {
  /** A whole new release has arrived, and waits for the game to be closed or for the player's word. */
  ready = false;
  #registration: ServiceWorkerRegistration | null = null;
  #asked = false;
  #looked = 0;
  readonly #watchers = new Set<() => void>();

  readonly watch = (watcher: () => void): (() => void) => { this.#watchers.add(watcher); return () => { this.#watchers.delete(watcher); }; };

  /** Harmless to call again. Without a worker, as in some private windows, the game is what it always was. */
  async start(): Promise<void> {
    // The types do not say that a page without https has none.
    const workers = navigator.serviceWorker as ServiceWorkerContainer | undefined;
    if (this.#asked || workers === undefined || isWrapped()) return;
    this.#asked = true;
    // Only what was asked for here may start the page afresh.
    workers.addEventListener('controllerchange', () => { if (this.#leaving) location.reload(); });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') this.#look(); });
    window.addEventListener('online', () => { void this.#register(workers); });
    await this.#register(workers);
    // On the home screen it is somebody's game, and the phone should not clear it away to make room.
    if (window.matchMedia('(display-mode: standalone)').matches) navigator.storage.persist().catch(() => undefined);
  }
  async #register(workers: ServiceWorkerContainer): Promise<void> {
    if (this.#registration?.active != null) return;
    try {
      const registration = await workers.register(new URL('sw.js', document.baseURI), { updateViaCache: 'none' });
      if (registration === this.#registration) return;
      this.#registration = registration;
      registration.addEventListener('updatefound', () => { registration.installing?.addEventListener('statechange', () => { this.#see(); }); });
      this.#see();
      // Left to itself, a browser takes half a minute to look.
      this.#update();
    } catch { /* No net, no room, or not allowed. The next start asks again. */ }
  }
  #see(): void {
    // Beside a worker at work, one that waits is a new release. The first one never waits.
    const ready = this.#registration?.waiting != null && this.#registration.active !== null;
    if (ready === this.ready) return;
    this.ready = ready;
    for (const watcher of this.#watchers) watcher();
  }
  /** A game kept open for days still hears of a new version. */
  #look(): void {
    if (Date.now() - this.#looked >= HOUR_MS) this.#update();
  }
  #update(): void {
    if (this.#registration?.active == null) return;
    this.#looked = Date.now();
    this.#registration.update().catch(() => undefined);
  }

  #leaving = false;
  /** Lets the new release take over, and starts it. */
  takeOver(): void {
    this.#leaving = true;
    this.#registration?.waiting?.postMessage('take over');
  }
}
export const offline = new Offline();
