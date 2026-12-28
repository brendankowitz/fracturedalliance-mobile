// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { Keeper, type Release } from './release';

const HOME = 'https://site.test/fracturedalliance-mobile/', FAMILY = 'fractured-alliance /fracturedalliance-mobile/ ';
const release = (version: string, ...hashed: string[]): Release => ({ version, files: Object.fromEntries(['index.html', 'icon-192.png', ...hashed.map((name) => `assets/${name}`)].map((file) => [file, `sha256-${version}`])) });
const OLD = release('one', 'code-a.js', 'rock.webp'), NEW = release('two', 'code-b.js', 'rock.webp');

/** A browser's caches, as far as they are used here. `room` is how many files still fit. */
class Shelf {
  readonly all = new Map<string, Map<string, Response>>();
  room = Infinity;
  keys = (): Promise<string[]> => Promise.resolve([...this.all.keys()]);
  delete = (name: string): Promise<boolean> => Promise.resolve(this.all.delete(name));
  open = (name: string): Promise<Cache> => {
    const held = this.all.get(name) ?? new Map<string, Response>();
    this.all.set(name, held);
    return Promise.resolve({
      keys: () => Promise.resolve([...held.keys()].map((url) => ({ url }))),
      match: (url: string) => Promise.resolve(held.get(url)?.clone()),
      put: (url: string, answer: Response) => {
        if (this.room <= 0) return Promise.reject(new DOMException('Full', 'QuotaExceededError'));
        this.room -= 1;
        held.set(url, answer);
        return Promise.resolve();
      },
    } as unknown as Cache);
  };
}
/** The site as one release, in which every file says which release it is from. `cut` is a file at which the net goes away. */
const net = (version: string, cut?: string) => vi.fn((asked: RequestInfo | URL) => {
  const url = asked instanceof Request ? asked.url : asked.toString();
  return cut !== undefined && url.endsWith(cut) ? Promise.reject(new TypeError('No net')) : Promise.resolve(new Response(`${version} ${url.slice(HOME.length)}`));
});
/** The files it was asked for. */
const askedOf = ({ mock }: ReturnType<typeof net>): string[] => mock.calls.map(([url]) => (url as string).slice(HOME.length)).sort();
const gone = (): Promise<Response> => Promise.reject(new TypeError('No net'));
const keeper = (shelf: Shelf, which: Release, fetcher: typeof fetch): Keeper => new Keeper(HOME, which, shelf as unknown as CacheStorage, fetcher);
const read = async (from: Keeper, file: string): Promise<string> => (await from.answer(new Request(HOME + file), file)).text();

describe('what the worker answers', () => {
  const here = keeper(new Shelf(), OLD, gone), asked = (url: string, mode: RequestMode = 'cors', method = 'GET'): string | null => here.fileFor({ url, mode, method });
  it('is the page and its files, wherever the game is put', () => {
    expect(asked(HOME, 'navigate')).toBe('index.html');
    expect(asked(`${HOME}?from=home`, 'navigate')).toBe('index.html');
    expect(asked(`${HOME}assets/rock.webp`)).toBe('assets/rock.webp');
    expect(asked(`${HOME}icon-192.png`)).toBe('icon-192.png');
  });
  it('is nothing for other sites, other pages, other games, or the link that starts afresh', () => {
    expect(asked('https://elsewhere.test/assets/rock.webp')).toBeNull();
    expect(asked('https://site.test/another-game/', 'navigate')).toBeNull();
    expect(asked(`${HOME}notes.html`, 'navigate')).toBeNull();
    expect(asked(`${HOME}sw.js`)).toBeNull();
    // Never kept, and it would hold on to an old worker while it is on its way.
    expect(asked(`${HOME}assets/title-ab12cd34.mp3`)).toBeNull();
    expect(asked(HOME, 'cors', 'POST')).toBeNull();
    expect(asked(`${HOME}?fresh`, 'navigate')).toBeNull();
  });
});

describe('a release', () => {
  it('plays without a net once it has all been fetched', async () => {
    const shelf = new Shelf();
    await keeper(shelf, OLD, net('one')).fill();
    for (const file of Object.keys(OLD.files)) expect(await read(keeper(shelf, OLD, gone), file)).toBe(`one ${file}`);
  });
  it('has every file checked, and its page never taken from the browser\'s own store', async () => {
    const site = net('one');
    await keeper(new Shelf(), OLD, site).fill();
    expect(site).toHaveBeenCalledWith(`${HOME}index.html`, expect.objectContaining({ integrity: 'sha256-one', cache: 'no-cache' }));
    expect(site).toHaveBeenCalledWith(`${HOME}assets/rock.webp`, expect.objectContaining({ integrity: 'sha256-one' }));
  });
  it('goes on where it was when the net went away', async () => {
    const shelf = new Shelf(), again = net('one');
    await expect(keeper(shelf, OLD, net('one', 'rock.webp')).fill()).rejects.toThrow('No net');
    await keeper(shelf, OLD, again).fill();
    expect(askedOf(again)).toEqual(['assets/rock.webp']);
  });
  it('is made whole again where the phone has lost some of it, as far as the net allows', async () => {
    const shelf = new Shelf(), site = net('one', 'index.html');
    await keeper(shelf, OLD, net('one')).fill();
    for (const file of ['index.html', 'icon-192.png']) shelf.all.get(`${FAMILY}one`)?.delete(HOME + file);
    await keeper(shelf, OLD, site).mend();
    expect(new Set(askedOf(site))).toEqual(new Set(['icon-192.png', 'index.html']));
    expect(await read(keeper(shelf, OLD, gone), 'icon-192.png')).toBe('one icon-192.png');
  });
  it('comes from the net where the phone does not answer, or from the phone after all if there is no net', async () => {
    vi.useFakeTimers();
    let wake = (): void => undefined;
    const shelf = new Shelf(), awake = new Promise<void>((ready) => { wake = ready; });
    await keeper(shelf, OLD, net('one')).fill();
    const slow = { keys: shelf.keys, open: (name: string) => awake.then(() => shelf.open(name)) } as unknown as Shelf;
    const online = read(keeper(slow, OLD, () => Promise.resolve(new Response('two id="entry-failed"'))), 'index.html'), offline = read(keeper(slow, OLD, gone), 'index.html');
    await vi.advanceTimersByTimeAsync(3000);
    expect(await online).toBe('two id="entry-failed"');
    wake();
    expect(await offline).toBe('one index.html');
    vi.useRealTimers();
  });
  it('does not take an error or a sign-in page for a kept file that is only slow', async () => {
    vi.useFakeTimers();
    const shelf = new Shelf(), missing = () => Promise.resolve(new Response('Gone', { status: 404 })), wifi = () => Promise.resolve(new Response('Sign in', { headers: { 'content-type': 'text/html; charset=utf-8' } }));
    await keeper(shelf, OLD, net('one')).fill();
    const slow = { keys: shelf.keys, open: (name: string) => new Promise((ready) => { setTimeout(ready, 5000); }).then(() => shelf.open(name)) } as unknown as Shelf;
    const answers = Promise.all([read(keeper(slow, OLD, missing), 'index.html'), read(keeper(slow, OLD, wifi), 'assets/rock.webp'), read(keeper(slow, OLD, wifi), 'index.html')]);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(await answers).toEqual(['one index.html', 'one assets/rock.webp', 'one index.html']);
    vi.useRealTimers();
    expect(await read(keeper(new Shelf(), OLD, missing), 'index.html')).toBe('Gone');
  });
  it('is what the net said, good or bad, where the phone never answers', async () => {
    vi.useFakeTimers();
    const dead = { keys: () => new Promise(() => undefined), open: () => new Promise(() => undefined) } as unknown as Shelf;
    const answer = read(keeper(dead, OLD, () => Promise.resolve(new Response('Gone', { status: 404 }))), 'index.html');
    await vi.advanceTimersByTimeAsync(15_000);
    expect(await answer).toBe('Gone');
    vi.useRealTimers();
  });
  it('is asked for once more, past the browser\'s own store, when a file is not what it should be', async () => {
    const shelf = new Shelf(), good = net('one');
    const spoilt = vi.fn((url: RequestInfo | URL, how?: RequestInit) => (how?.cache === 'reload' ? good(url) : Promise.reject(new TypeError('Wrong hash'))));
    await keeper(shelf, OLD, spoilt).fill();
    expect(await read(keeper(shelf, OLD, gone), 'assets/code-a.js')).toBe('one assets/code-a.js');
  });
  it('leaves nothing on a phone that is full', async () => {
    const shelf = new Shelf();
    shelf.room = 2;
    await expect(keeper(shelf, OLD, net('one')).fill()).rejects.toThrow('Full');
    expect(shelf.all.size).toBe(0);
  });
  it('is asked of the net where the phone has lost it', async () => {
    expect(await read(keeper(new Shelf(), OLD, net('one')), 'index.html')).toBe('one index.html');
    const broken = { keys: () => Promise.reject(new Error('Broken')), open: () => Promise.reject(new Error('Broken')) } as unknown as Shelf;
    expect(await read(keeper(broken, OLD, net('one')), 'assets/rock.webp')).toBe('one assets/rock.webp');
  });
});

describe('a new release', () => {
  async function both(): Promise<Shelf> {
    const shelf = new Shelf();
    await keeper(shelf, OLD, net('one')).fill();
    await keeper(shelf, NEW, net('two')).fill();
    return shelf;
  }
  it('fetches only what has changed', async () => {
    const shelf = new Shelf(), site = net('two');
    await keeper(shelf, OLD, net('one')).fill();
    await keeper(shelf, NEW, site).fill();
    expect(askedOf(site)).toEqual(['assets/code-b.js', 'icon-192.png', 'index.html']);
  });
  it('is never mixed with the old one, whichever of them is at work', async () => {
    const shelf = await both();
    expect(await read(keeper(shelf, OLD, gone), 'index.html')).toBe('one index.html');
    expect(await read(keeper(shelf, NEW, gone), 'index.html')).toBe('two index.html');
  });
  it('still has the files of the old one for a window that is open on it', async () => {
    expect(await read(keeper(await both(), NEW, gone), 'assets/code-a.js')).toBe('one assets/code-a.js');
  });
  it('clears away the old one, which never clears away the new one', async () => {
    const shelf = await both();
    shelf.all.set('another game', new Map());
    await keeper(shelf, OLD, gone).tidy();
    expect([...shelf.all.keys()]).toEqual([`${FAMILY}one`, `${FAMILY}two`, 'another game']);
    await keeper(shelf, NEW, gone).tidy();
    expect([...shelf.all.keys()]).toEqual([`${FAMILY}two`, 'another game']);
  });
  it('can take everything of ours away again', async () => {
    const shelf = await both();
    shelf.all.set('another game', new Map());
    await keeper(shelf, NEW, gone).leave();
    expect([...shelf.all.keys()]).toEqual(['another game']);
  });
});
