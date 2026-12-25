import { useEffect, useState, type KeyboardEvent } from 'react';

/** For a sheet that anybody may close: Escape does, and what had the keyboard before gets it back. Goes on the sheet's `onKeyDown`. */
export function useSheet(close: () => void): (event: KeyboardEvent) => void {
  const [opener] = useState(() => document.activeElement);
  useEffect(() => () => { if (opener instanceof HTMLElement) opener.focus(); }, [opener]);
  return ({ key }) => { if (key === 'Escape') close(); };
}

/** Goes on whatever can be taller than the screen, as its `ref`. The button that has the keyboard is at the bottom, and a browser would open it there. */
export const fromTop = (over: HTMLElement | null): void => { if (over !== null) over.scrollTop = 0; };
