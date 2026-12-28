/** The sign of each of the four peoples, small enough for the header: a claw, a soup bowl, a block of stone, and a house. */
import type { ReactElement } from 'react';
import type { People } from '@game/patches';

const SIGNS: Readonly<Record<People, readonly [colour: string, path: string]>> = {
  kryll: ['#ff7a68', 'M4 3c5 2 8 7 8 18C7 17 4 11 4 3zM20 3c-3 2-5 5-6 9 1 2 1 4 1 6 4-4 6-9 5-15z'],
  hollum: ['#ffc65c', 'M2 11h20c0 5-3 9-7 10H9c-4-1-7-5-7-10zM8 2c2 2-1 4 1 7H7C5 6 8 5 8 2zM15 2c2 2-1 4 1 7h-2c-2-3 1-4 1-7z'],
  grund: ['#9fb4d8', 'M12 2l9 5v10l-9 5-9-5V7zM12 5L6 8l6 3 6-3z'],
  us: ['#7ff0b4', 'M12 2l10 9h-3v10h-5v-6h-4v6H5V11H2z'],
};
export function Sign({ who }: { readonly who: People }): ReactElement {
  const [colour, path] = SIGNS[who];
  return <svg className="whose" viewBox="0 0 24 24" fill={colour} fillRule="evenodd" aria-hidden="true"><path d={path} /></svg>;
}
