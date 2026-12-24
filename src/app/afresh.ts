/** The page's own script in index.html starts the game afresh from the net, so that it can do so even when nothing in here runs. */
declare global { interface Window { again(): void } }

/** Fetches the newest release in place of the one that is kept, without touching the save. */
export function startAfresh(): void { window.again(); }
/** Whether that has been done since the game was opened. */
export function startedAfresh(): boolean {
  try { return sessionStorage.getItem('fractured-alliance.afresh') !== null; } catch { return true; }
}
