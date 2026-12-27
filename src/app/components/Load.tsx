import { useEffect, useRef, type ReactElement } from 'react';
import type { Session } from '../Session';

const EVERY_MS = 85;

/**
 * Loads one crate at once, then more for as long as it is held, at the same rate however slow the phone is. Whatever
 * opens over it lets go of it, even under a finger that has not moved, and it must then be pressed anew.
 */
export function Load({ session, label, what, able, missing, load }: {
  readonly session: Session;
  readonly label: string;
  /** What goes, where it stands beside another such button. */
  readonly what?: string | undefined;
  readonly able: boolean;
  /** Why it cannot be pressed, when it cannot. */
  readonly missing: string;
  /** Says whether any went. */
  readonly load: (crates: number) => boolean;
}): ReactElement {
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const stop = (): void => { if (timer.current !== null) clearInterval(timer.current); timer.current = null; };
  useEffect(() => stop, []);
  const send = (crates: number): void => { if (!load(crates)) stop(); };
  const hold = (): void => {
    stop();
    const start = performance.now();
    let loaded = 1;
    timer.current = setInterval(() => {
      if (session.covered) { stop(); return; }
      const due = 1 + Math.floor((performance.now() - start) / EVERY_MS), crates = due - loaded;
      loaded = due;
      if (crates > 0) send(crates);
    }, EVERY_MS);
    send(1);
  };
  return (
    <button type="button" className="go load" disabled={!able} aria-label={able ? label : `${label}. ${missing}`}
      onPointerDown={(e) => {
        // A touch belongs to the button it began on, so it would never be seen to leave.
        if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
        hold();
      }}
      onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop} onContextMenu={(e) => { e.preventDefault(); }}
      // From a keyboard there is no pointer to hold.
      onClick={(e) => { if (e.detail === 0) send(1); }}>Load{!able ? <small>{missing}</small> : what !== undefined && <small>{what}</small>}</button>
  );
}
