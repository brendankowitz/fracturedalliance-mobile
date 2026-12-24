/** The page's side of the service worker: asks for it once the title is up, and says when a new version waits. */
import { ownVersion, startAfresh } from './afresh';

const HOUR_MS = 3_600_000;
/** How long a new release may take to take over, before it is fetched from the net instead. */
const TAKES_MS = 10_000;
/** How long a waiting worker has to say which release it is. */
const SAYS_MS = 3000;
/** An app wrapped for a shop carries its own files, and must never get others. */
const isWrapped = (): boolean => 'Capacitor' in window;

/** A page without https has none, which the types do not say. Where they are forbidden, even looking can fail. */
function allowed(): ServiceWorkerContainer | undefined {
  try { return navigator.serviceWorker; } catch { return undefined; }
}
/** Which release a worker belongs to, or null if it does not say. */
const versionOf = (worker: ServiceWorker): Promise<unknown> => new Promise((say) => {
  const { port1, port2 } = new MessageChannel();
  port1.onmessage = ({ data }) => { port1.close(); say(data); };
  setTimeout(() => { port1.close(); say(null); }, SAYS_MS);
  worker.postMessage('which', [port2]);
});

export class Offline {
  /** A whole new release has arrived, and waits for the game to be closed or for the player's word. */
  ready = false;
  /** It is taking over. The page starts afresh in a moment, so nothing may be begun. */
  leaving = false;
  #registration: ServiceWorkerRegistration | null = null;
  #asked = false;
  #looked = 0;
  readonly #watchers = new Set<() => void>();

  readonly watch = (watcher: () => void): (() => void) => { this.#watchers.add(watcher); return () => { this.#watchers.delete(watcher); }; };

  /** Harmless to call again. Without a worker, as in some private windows, the game is what it always was. */
  async start(): Promise<void> {
    if (this.#asked || isWrapped()) return;
    const workers = allowed();
    if (workers === undefined) return;
    this.#asked = true;
    // Only what was asked for here may start the page afresh.
    workers.addEventListener('controllerchange', () => { if (this.leaving) location.reload(); else void this.#see(); });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') this.#look(); });
    window.addEventListener('online', () => { void this.#register(workers); });
    await this.#register(workers);
    // On the home screen it is somebody's game, and the phone should not clear it away to make room.
    if (window.matchMedia('(display-mode: standalone)').matches) try { await navigator.storage.persist(); } catch { /* Older phones cannot be asked. */ }
  }
  async #register(workers: ServiceWorkerContainer): Promise<void> {
    if (this.#registration?.active != null) return;
    try {
      const registration = await workers.register(new URL('sw.js', document.baseURI), { updateViaCache: 'none' });
      // Another window can have held on to a worker whose files were dropped.
      registration.active?.postMessage('mend');
      if (registration === this.#registration) return;
      this.#registration = registration;
      const follow = (): void => { registration.installing?.addEventListener('statechange', () => { void this.#see(); }); };
      registration.addEventListener('updatefound', follow);
      // One can be on its way already, asked for by another window or by the browser itself.
      follow();
      void this.#see();
      // Left to itself, a browser takes half a minute to look.
      this.#update();
    } catch { /* No net, no room, or not allowed. The next start asks again. */ }
  }
  async #see(): Promise<void> {
    // Beside a worker at work, one that waits is another release. The first one never waits. But a page that came from the net
    // can be that release already, and one that was taken back can leave this very release waiting.
    const waiting = this.#registration?.active == null ? null : this.#registration.waiting;
    const ready = waiting !== null && await versionOf(waiting) !== ownVersion();
    if ((this.#registration?.waiting ?? null) === waiting) this.#tell({ ready });
  }
  #tell(now: { readonly ready?: boolean; readonly leaving?: boolean }): void {
    const { ready = this.ready, leaving = this.leaving } = now;
    if (ready === this.ready && leaving === this.leaving) return;
    Object.assign(this, { ready, leaving });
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

  /** Lets the new release take over, and starts it. */
  takeOver(): void {
    const waiting = this.#registration?.waiting ?? null;
    // Another window was quicker.
    if (waiting === null) { location.reload(); return; }
    this.#tell({ leaving: true });
    waiting.postMessage('take over');
    // A browser may never let go of the old worker while the page is open. The screen stays covered until the page goes, so nothing is being played.
    setTimeout(() => { startAfresh(false); }, TAKES_MS);
  }
}
export const offline = new Offline();
