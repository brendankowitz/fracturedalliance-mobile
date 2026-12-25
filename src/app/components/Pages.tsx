/** Things said one after another, with one button under them that is always in the same place. */
import { useState, type ReactElement, type ReactNode } from 'react';
import type { Talk } from '../../story/types';
import { Said } from './Calling';

export const talks = (all: readonly Talk[]): readonly ReactElement[] => all.map((talk, n) => <Said key={n} talk={talk} />);
export function Pages({ pages, then, children }: { readonly pages: readonly ReactNode[]; /** On the button of the last page. */ readonly then: { readonly name: string; readonly go: () => void }; readonly children?: ReactNode }): ReactElement {
  const [at, turn] = useState(0), last = at >= pages.length - 1;
  return (
    <>
      <div className="page" key={at} aria-live="polite">{pages[at]}</div>
      <button type="button" className="go whole" data-testid="next" autoFocus onClick={() => { if (last) then.go(); else turn(at + 1); }}>{last ? then.name : 'Go on'}</button>
      {children}
    </>
  );
}
