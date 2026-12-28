/**
 * What the service worker decides, kept apart from its events so that it can be tested.
 *
 * Each release has a cache of its own, which counts for nothing until every file is in it. A page always gets the
 * files of one release: index.html comes from the cache too, because one fetched from the net could belong to a
 * later release than the files kept here, and an older game must never open the save of a newer one.
 */

/** Written into the worker by the build: every file of the site, with the hash that the browser checks it against. */
export interface Release { readonly version: string; readonly files: Readonly<Record<string, string>> }

const PAGE = 'index.html';
/** Files with their hash in their name. The same name is always the same file, in any release. */
const isFixed = (file: string): boolean => file.startsWith('assets/');
const isHtml = ({ headers }: Response): boolean => headers.get('content-type')?.startsWith('text/html') === true;
/** A wifi's sign-in page also answers with all well. */
const isGame = async (page: Response): Promise<boolean> => (await page.clone().text()).includes('entry-failed');
/** How many files are fetched at once, so that a slow line has room for the game itself. */
const AT_ONCE = 3;
/** A phone's storage can hang. After this long the net is asked as well, and whoever answers first is believed. If the net has failed too, it is waited for a little longer. */
const HANGS_MS = 3000, DEAD_MS = 12_000;

export class Keeper {
  readonly #scope: URL;
  readonly #release: Release;
  readonly #caches: CacheStorage;
  readonly #fetch: typeof fetch;
  /** Other games may live on the same site, and other copies of this one in other folders. */
  readonly #family: string;
  readonly #name: string;

  get version(): string { return this.#release.version; }
  constructor(scope: string, release: Release, caches: CacheStorage, fetcher: typeof fetch) {
    this.#scope = new URL(scope);
    this.#release = release;
    this.#caches = caches;
    this.#fetch = fetcher;
    this.#family = `fractured-alliance ${this.#scope.pathname} `;
    this.#name = this.#family + release.version;
  }
  #url(file: string): string { return new URL(file, this.#scope).href; }
  async #ours(): Promise<string[]> { return (await this.#caches.keys()).filter((name) => name.startsWith(this.#family)); }

  /** Fetches the whole release, or fails. What did arrive is kept for the next try, unless there was no room for it. */
  async fill(): Promise<void> {
    const cache = await this.#caches.open(this.#name), had = new Set((await cache.keys()).map(({ url }) => url));
    const left = Object.entries(this.#release.files).filter(([file]) => !had.has(this.#url(file)));
    const work = async (): Promise<void> => {
      for (let next = left.shift(); next !== undefined; next = left.shift()) await this.#keep(cache, ...next);
    };
    try { await Promise.all(Array.from({ length: AT_ONCE }, work)); } catch (error) {
      left.length = 0;
      if (error instanceof DOMException && error.name === 'QuotaExceededError') await this.#caches.delete(this.#name);
      throw error;
    }
  }
  /** Fetches again what this release has lost, as far as it can still be had. It never throws away what is there. */
  async mend(): Promise<void> {
    const cache = await this.#caches.open(this.#name), had = new Set((await cache.keys()).map(({ url }) => url));
    for (const [file, integrity] of Object.entries(this.#release.files)) {
      if (!had.has(this.#url(file))) try { await this.#keep(cache, file, integrity); } catch { /* The next start tries again. */ }
    }
  }
  async #keep(cache: Cache, file: string, integrity: string): Promise<void> {
    const url = this.#url(file), known = isFixed(file) ? await this.#find(url) : undefined;
    // The hash also turns away the page of a hotel's wifi, and a file of another release.
    const get = async (how: RequestCache): Promise<Response> => {
      const answer = await this.#fetch(url, { integrity, cache: how, priority: 'low' });
      if (!answer.ok) throw new Error(`${file}: ${answer.status}`);
      return answer;
    };
    // The browser's own store may hold a spoilt copy, and would give it out again each time.
    await cache.put(url, known ?? await get(isFixed(file) ? 'default' : 'no-cache').catch(() => get('reload')));
  }
  /** Looks in this release first, and then in any other. */
  async #find(url: string): Promise<Response | undefined> {
    for (const name of new Set([this.#name, ...await this.#ours()])) {
      const found = await (await this.#caches.open(name)).match(url, { ignoreVary: true });
      if (found !== undefined) return found;
    }
    return undefined;
  }

  /** The kept file that answers a request, or null when the request is none of ours. */
  fileFor({ method, mode, url }: Pick<Request, 'method' | 'mode' | 'url'>): string | null {
    const { origin, pathname, search } = new URL(url), { pathname: home } = this.#scope;
    if (method !== 'GET' || origin !== this.#scope.origin || !pathname.startsWith(home)) return null;
    const file = pathname.slice(home.length);
    if (mode === 'navigate') return search !== '?fresh' && (file === '' || file === PAGE) ? PAGE : null;
    // Voices and music are never kept, and one that is still on its way would hold on to this worker when a new release wants to take over.
    if (file.endsWith('.mp3')) return null;
    return isFixed(file) || Object.hasOwn(this.#release.files, file) ? file : null;
  }
  async #kept(file: string): Promise<Response | undefined> {
    const url = this.#url(file);
    try { return isFixed(file) ? await this.#find(url) : await (await this.#caches.open(this.#name)).match(url, { ignoreVary: true }); } catch { return undefined; }
  }
  /** Never fails for want of a cache: the net is always asked in the end. */
  async answer(request: Request, file: string): Promise<Response> {
    const kept = this.#kept(file), soon = await Promise.race([kept, new Promise<undefined>((late) => { setTimeout(late, HANGS_MS); })]);
    if (soon !== undefined) return soon;
    const net = this.#fetch(request), after = kept.then((found) => found ?? net), dead = new Promise<never>((_, fail) => { setTimeout(() => { fail(new Error('The storage hangs')); }, DEAD_MS); });
    // An error, or a wifi's sign-in page in place of a picture, is no reason to give up on the kept file.
    const good = net.then(async (answer) => { if (!answer.ok || !(file === PAGE ? await isGame(answer) : !isHtml(answer))) throw new Error(`${file}: not from the net`); return answer; });
    return Promise.any([good, Promise.race([after, dead])]).catch(() => net);
  }

  /** Drops what earlier releases left. Not to be asked while another release waits: after going back to an old one, that may be the earlier. */
  async tidy(): Promise<void> {
    const names = await this.#ours();
    await Promise.all(names.slice(0, Math.max(0, names.indexOf(this.#name))).map((name) => this.#caches.delete(name)));
  }
  /** Drops everything, for a worker that is being taken away. */
  async leave(): Promise<void> { await Promise.all((await this.#ours()).map((name) => this.#caches.delete(name))); }
}
