/** What the next rock is called, after the last one was flown into the courthouse. */
import type { ReactElement } from 'react';
import { ANVIL, LONGEST } from '../rockName';
import './ending.css';

export const Naming = ({ name, change }: { readonly name: string; readonly change: (name: string) => void }): ReactElement => (
  <label className="led naming"><span>Helion has found you another rock. What is it called?</span><input value={name} maxLength={LONGEST} placeholder={ANVIL} autoComplete="off" spellCheck={false} onChange={(event) => { change(event.target.value); }} /></label>
);
