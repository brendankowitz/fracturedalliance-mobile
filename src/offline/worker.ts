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
  readonly registration: { readonly scope: string; unregister(): Promise<boolean> };
  readonly clients: { claim(): Promise<void>; matchAll(which: { readonly type: 'window'; readonly includeUncontrolled: true }): Promise<readonly { readonly id: string }[]> };
  skipWaiting(): Promise<void>;
  addEventListener(name: 'install' | 'activate', listener: (event: Late) => void): void;
  addEventListener(name: 'fetch', listener: (event: Fetching) => void): void;
  addEventListener(name: 'message', listener: (event: MessageEvent & Late) => void): void;
}
declare const __RELEASE__: Release;

const here = self as unknown as Surroundings, keeper = new Keeper(here.registration.scope, __RELEASE__, caches, (...asked) => fetch(...asked));

/** With another window open on an earlier release, its files stay. */
async function tidy({ clientId, resultingClientId }: Fetching): Promise<void> {
  const others = (await here.clients.matchAll({ type: 'window', includeUncontrolled: true })).filter(({ id }) => id !== clientId && id !== resultingClientId);
  if (others.length === 0) await keeper.tidy();
}

if (RETIRED) {
  here.addEventListener('install', (event) => { event.waitUntil(here.skipWaiting()); });
  here.addEventListener('activate', (event) => { event.waitUntil(keeper.leave().then(() => here.registration.unregister())); });
} else {
  here.addEventListener('install', (event) => { event.waitUntil(keeper.fill()); });
  // The page of a first visit is served from here too, as soon as everything has arrived.
  here.addEventListener('activate', (event) => { event.waitUntil(here.clients.claim()); });
  // Sent when the player taps "A new version is ready".
  here.addEventListener('message', (event) => { if (event.data === 'take over') event.waitUntil(here.skipWaiting()); });
  here.addEventListener('fetch', (event) => {
    const file = keeper.fileFor(event.request);
    if (file === null) return;
    event.respondWith(keeper.answer(event.request, file));
    if (event.request.mode === 'navigate') event.waitUntil(tidy(event));
  });
}
