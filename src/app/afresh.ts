/** The page's own script in index.html starts the game afresh from the net, so that it can do so even when nothing in here runs. */
declare global { interface Window { again(broke: boolean): void } }

const KEY = 'fractured-alliance.afresh';
/** The build writes into the page which release it is. */
export const ownVersion = (): string => document.querySelector<HTMLMetaElement>('meta[name=release]')?.content ?? '';

/** Fetches the newest release in place of the one that is kept, without touching the save. Whether something `broke` is remembered, in case the newest breaks too. */
export function startAfresh(broke: boolean): void { window.again(broke); }
/** Whether this very release is the one that was fetched so, because one had broken. */
export function startedAfresh(): boolean {
  try { return sessionStorage.getItem(KEY) === ownVersion(); } catch { return true; }
}
/** It works after all, so whatever breaks from now on is something new. */
export function worksAgain(): void {
  try { sessionStorage.removeItem(KEY); } catch { /* Then nothing was remembered either. */ }
}

/** How long the net may take to answer when we look whether it is there. */
const ANSWERS_MS = 8000;
/** Whether the net gives us this very page, past everything that is kept. A wifi that only shows its sign-in page does not count. */
export async function netIsThere(): Promise<boolean> {
  const stop = new AbortController(), late = setTimeout(() => { stop.abort(); }, ANSWERS_MS);
  try {
    const answer = await fetch(new URL('./', location.href), { cache: 'no-store', signal: stop.signal });
    return answer.ok && (await answer.text()).includes('id="entry-failed"');
  } catch { return false; } finally { clearTimeout(late); }
}

const BACK = 'fractured-alliance.back';
/** Where the player was when the page had to start afresh for a file that did not come. Only the captains need to know which. */
export type Back = `captain ${number}` | 'play' | 'archive' | 'belt' | 'rescue' | 'hall';
const isBack = (text: string | null): text is Back => text !== null && /^(captain \d+|play|archive|belt|rescue|hall)$/.test(text);
export function rememberBack(back: Back): void {
  try { sessionStorage.setItem(BACK, back); } catch { /* Then it is the title. */ }
}
/** It is told once, so that a later reload begins at the title as always. */
export function takeBack(): Back | null {
  try {
    const text = sessionStorage.getItem(BACK);
    sessionStorage.removeItem(BACK);
    return isBack(text) ? text : null;
  } catch { return null; }
}
