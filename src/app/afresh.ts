/** The page's own script in index.html starts the game afresh from the net, so that it can do so even when nothing in here runs. */
declare global { interface Window { again(): void } }

const KEY = 'fractured-alliance.afresh';
/** The build writes into the page which release it is. */
export const ownVersion = (): string => document.querySelector<HTMLMetaElement>('meta[name=release]')?.content ?? '';

/** Fetches the newest release in place of the one that is kept, without touching the save. */
export function startAfresh(): void { window.again(); }
/** Whether this very release is the one that was fetched so, because another had broken. */
export function startedAfresh(): boolean {
  try { return sessionStorage.getItem(KEY) === ownVersion(); } catch { return true; }
}
/** It works after all, so whatever breaks from now on is something new. */
export function worksAgain(): void {
  try { sessionStorage.removeItem(KEY); } catch { /* Then nothing was remembered either. */ }
}
