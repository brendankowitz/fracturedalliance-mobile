import { useRef, useState } from 'react';

const SLIP_MS = 300;

/**
 * For whatever costs something: the first tap asks, and the second one does it. A second tap that comes at once is
 * the same slip of the finger, and is ignored. `asked` is the question that is open now. Where it can come to mean
 * something else while it is open, `about` says what it means, and a new meaning closes it.
 */
export function useSure<Question extends string | number>(about = ''): { readonly asked: Question | null; readonly ask: (question: Question, yes: () => void) => void; readonly forget: () => void } {
  const [open, setOpen] = useState<{ readonly question: Question; readonly about: string } | null>(null), since = useRef(0), asked = open?.about === about ? open.question : null;
  // It does not come back when it means the same again.
  if (open !== null && asked === null) setOpen(null);
  const ask = (question: Question, yes: () => void): void => {
    const now = performance.now();
    if (asked !== question) { since.current = now; setOpen({ question, about }); return; }
    if (now - since.current < SLIP_MS) return;
    setOpen(null);
    yes();
  };
  return { asked, ask, forget: () => { setOpen(null); } };
}
