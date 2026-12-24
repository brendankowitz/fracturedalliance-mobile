/** The service worker: it keeps the whole game on the phone. The build writes it to sw.js, beside index.html. */
import { Keeper, type Release } from './release';

/**
 * The way out, if a worker that has been published turns out to be broken: set this to true and publish. Every phone
 * looks for a new worker each time the game starts. This one deletes what was kept and takes itself away.
 */
const RETIRED = false as boolean;

/** The part of a worker's surroundings that is used here. TypeScript cannot have a page's and a worker's at once. */
interface Late extends Event { waitUntil(work: Promise<unknown>): void }
interface Fetching extends Late { readonly request: Request; readonly clientId: string; readonly resultingClientId: string; respondWith(answer: Promise<Response>): void }
interface Surroundings {
  readonly registration: { readonly scope: string; readonly installing: object | null; readonly waiting: object | null; unregister(): Promise<boolean> };
  readonly clients: { claim(): Promise<void>; matchAll(which: { readonly type: 'window'; readonly includeUncontrolled: true }): Promise<readonly { readonly id: string }[]> };
  skipWaiting(): Promise<void>;
  addEventListener(name: 'install' | 'activate', listener: (event: Late) => void): void;
  addEventListener(name: 'fetch', listener: (event: Fetching) => void): void;
  addEventListener(name: 'message', listener: (event: MessageEvent & Late) => void): void;
}
declare const __RELEASE__: Release;

const here = self as unknown as Surroundings, keeper = new Keeper(here.registration.scope, __RELEASE__, caches, (...asked) => fetch(...asked));

/** Makes good what the phone has lost, and clears away older releases, unless a window or a worker still wants one. */
async function keepHouse({ clientId, resultingClientId }: Fetching): Promise<void> {
  await keeper.mend();
  const others = (await here.clients.matchAll({ type: 'window', includeUncontrolled: true })).filter(({ id }) => id !== clientId && id !== resultingClientId);
  const { installing, waiting } = here.registration;
  if (others.length === 0 && installing === null && waiting === null) await keeper.tidy();
}

if (RETIRED) {
  here.addEventListener('install', (event) => { event.waitUntil(here.skipWaiting()); });
  here.addEventListener('activate', (event) => { event.waitUntil(keeper.leave().then(() => here.registration.unregister())); });
} else {
  here.addEventListener('install', (event) => { event.waitUntil(keeper.fill()); });
  // The page of a first visit is served from here too, as soon as everything has arrived.
  here.addEventListener('activate', (event) => { event.waitUntil(here.clients.claim()); });
  here.addEventListener('message', (event) => {
    // Sent when the player taps "A new version is ready", and before that is shown, to know whether it is one.
    if (event.data === 'take over') event.waitUntil(here.skipWaiting());
    else if (event.data === 'mend') event.waitUntil(keeper.mend());
    else if (event.data === 'which') event.ports[0]?.postMessage(keeper.version);
  });
  here.addEventListener('fetch', (event) => {
    const file = keeper.fileFor(event.request);
    if (file === null) return;
    event.respondWith(keeper.answer(event.request, file));
    if (event.request.mode === 'navigate') event.waitUntil(keepHouse(event));
  });
}
