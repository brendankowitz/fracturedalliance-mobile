import { useEffect, useRef, type ReactElement } from 'react';

const EVERY_MS = 85;

/** Loads one crate at once, then more for as long as it is held, at the same rate however slow the phone is. `load` says whether any went. */
export function Load({ label, able, load }: { readonly label: string; readonly able: boolean; readonly load: (crates: number) => boolean }): ReactElement {
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const stop = (): void => { if (timer.current !== null) clearInterval(timer.current); timer.current = null; };
  useEffect(() => stop, []);
  const send = (crates: number): void => { if (!load(crates)) stop(); };
  const hold = (): void => {
    stop();
    const start = performance.now();
    let loaded = 1;
    timer.current = setInterval(() => {
      const due = 1 + Math.floor((performance.now() - start) / EVERY_MS), crates = due - loaded;
      loaded = due;
      if (crates > 0) send(crates);
    }, EVERY_MS);
    send(1);
  };
  return (
    <button type="button" className="go load" disabled={!able} aria-label={label}
      onPointerDown={(e) => {
        // A touch belongs to the button it began on, so it would never be seen to leave.
        if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
        hold();
      }}
      onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop} onContextMenu={(e) => { e.preventDefault(); }}
      // From a keyboard there is no pointer to hold.
      onClick={(e) => { if (e.detail === 0) send(1); }}>Load</button>
  );
}
