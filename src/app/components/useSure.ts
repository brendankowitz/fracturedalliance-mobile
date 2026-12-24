import { useRef, useState } from 'react';

const SLIP_MS = 300;

/**
 * For whatever costs something: the first tap asks, and the second one does it. A second tap that comes at once is
 * the same slip of the finger, and is ignored. `asked` is the question that is open now.
 */
export function useSure<Question extends string | number>(): { readonly asked: Question | null; readonly ask: (question: Question, yes: () => void) => void; readonly forget: () => void } {
  const [asked, setAsked] = useState<Question | null>(null), since = useRef(0);
  const ask = (question: Question, yes: () => void): void => {
    const now = performance.now();
    if (asked !== question) { since.current = now; setAsked(question); return; }
    if (now - since.current < SLIP_MS) return;
    setAsked(null);
    yes();
  };
  return { asked, ask, forget: () => { setAsked(null); } };
}
