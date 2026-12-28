/** Whether the game can be put on the home screen from here, and how. */

/** What Chrome hands over so that the page can ask in its own time. The types do not know it. */
interface Offer extends Event { prompt(): Promise<unknown> }
export type Way = 'ask' | 'iphone' | 'android';

/** An iPad as well. It says that it is a Mac, but no Mac has a screen to touch. */
export const isIphone = (): boolean => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1);

export class Install {
  #offer: Offer | null = null;
  #done = false;
  readonly #watchers = new Set<() => void>();
  readonly watch = (watcher: () => void): (() => void) => { this.#watchers.add(watcher); return () => { this.#watchers.delete(watcher); }; };
  #changed(): void { for (const watcher of this.#watchers) watcher(); }

  constructor() {
    // Kept for the settings. Left alone, it would come up over the game.
    window.addEventListener('beforeinstallprompt', (event) => { event.preventDefault(); this.#offer = event as Offer; this.#changed(); });
    window.addEventListener('appinstalled', () => { this.#offer = null; this.#done = true; this.#changed(); });
  }

  /** Null where the game is on the home screen already, or cannot be put there. */
  readonly way = (): Way | null => {
    if (this.#done || 'Capacitor' in window || window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true) return null;
    if (this.#offer !== null) return 'ask';
    if (isIphone()) return 'iphone';
    return navigator.userAgent.includes('Android') ? 'android' : null;
  };
  /** An offer is good for one question. */
  ask(): void { const offer = this.#offer; this.#offer = null; this.#changed(); offer?.prompt().catch(() => undefined); }
}
export const install = new Install();
