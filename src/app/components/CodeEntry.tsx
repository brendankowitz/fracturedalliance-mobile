import { useState, type ReactElement } from 'react';

/** Where a friend's code is typed. It is read as it is typed, and only a real one can be used. */
export function CodeEntry({ read, use, close }: { readonly read: (text: string) => number | null; readonly use: (seed: number) => void; readonly close: () => void }): ReactElement {
  const [text, setText] = useState(''), seed = read(text), full = /\d\d\s*$/.test(text);
  return (
    <form className="code" onSubmit={(event) => { event.preventDefault(); if (seed !== null) use(seed); }}>
      <label className="led"><span>A friend&apos;s belt code</span>
        <input value={text} autoFocus autoComplete="off" autoCapitalize="words" spellCheck={false} enterKeyHint="go" maxLength={30} placeholder="Kettle Moss 42" onChange={(event) => { setText(event.target.value); }} />
      </label>
      <p className={`aside ${full && seed === null ? 'red' : ''}`} role="status">{seed !== null ? 'That is a belt we know.' : full ? 'We have no belt of that name. Two words and two digits.' : 'Two words and two digits. Spelling is forgiven.'}</p>
      <div className="actions">
        <button type="button" className="go dim" onClick={close}>Back</button>
        <button type="submit" className="go" disabled={seed === null}>Use it</button>
      </div>
    </form>
  );
}
