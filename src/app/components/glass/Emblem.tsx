/** What stands in the middle of the rings until somebody picks up: a sign for each caller, drawn in their light. */
import type { ReactElement } from 'react';
import type { GlassLook } from '../../story';

const HAT = <><path d="M18 45c10 7 54 7 64 0" /><path d="M29 47V30c0-16 42-16 42 0v17" /><path d="M29 38c9 5 33 5 42 0" /><circle cx="38" cy="62" r="9" /><path d="M50 76c-6-8-16-4-20 4 8 4 16 2 20-4 4 6 12 8 20 4-4-8-14-12-20-4" /></>;
const SUN = <><circle cx="50" cy="50" r="15" />{Array.from({ length: 12 }, (_, n) => <path key={n} d="M50 13v12" transform={`rotate(${String(n * 30)} 50 50)`} />)}</>;
// Anvil: its ridge and its top, the stone below, its dome, and three engines with their flames.
const OURS = <><path d="M7 34l2-13 8-9 9-2 6 8 12 3 9 9" /><path d="M7 34l6-4h74l6 4-10 8-22 3H36l-20-3z" /><path d="M7 34l2 11 8 5 6 3 7 6 11 2 8 7 9-7 11-2 7-6 6-3 8-5 3-11" /><path d="M56 30a13 13 0 0 1 26 0z" fill="#fff" /><path d="M17 56h6l3 8H14zM46 72h7l3 8H43zM77 56h6l3 8H74z" fill="#fff" strokeWidth="1.5" /><path d="M16.5 71h7L20 81zM45.5 87h8l-4 10zM76.5 71h7L80 81z" fill="#fff" strokeWidth="2.5" /></>;
const SIGNS: Readonly<Record<Exclude<GlassLook, 'sos'>, ReactElement>> = {
  // A rubber stamp, and what it has just stamped.
  vex: <><path d="M42 47c0-9-7-12-7-20a15 15 0 0 1 30 0c0 8-7 11-7 20" /><path d="M27 61c0-9 6-14 15-14h16c9 0 15 5 15 14v6H27z" /><path d="M24 81h52" /></>,
  odo: HAT,
  hiding: HAT,
  // Three stones that have not fallen over yet.
  elder: <><path d="M20 82c-6-10 4-20 30-20s36 10 30 20z" /><path d="M30 61c-5-9 4-17 20-17s25 8 20 17" /><path d="M39 43c-4-9 2-19 11-19s15 10 11 19" /></>,
  // A plug from the switchboard, not put in.
  wren: <><path d="M50 12v14M43 26h14v14H43z" /><path d="M37 40h26v20a13 13 0 0 1-26 0z" /><path d="M50 73c0 14 30 2 30 16" /></>,
  marlow: SUN,
  advisor: OURS,
  helion: SUN,
  crew: OURS,
  news: <><path d="M50 50v36M38 86h24" /><circle cx="50" cy="42" r="6" /><path d="M35 57a21 21 0 0 1 0-30M65 57a21 21 0 0 0 0-30M24 67a36 36 0 0 1 0-50M76 67a36 36 0 0 0 0-50" /></>,
  recording: <><circle cx="29" cy="46" r="17" /><circle cx="71" cy="46" r="17" /><circle cx="29" cy="46" r="5" /><circle cx="71" cy="46" r="5" /><path d="M20 70h60" /></>,
  // One light, a long way off.
  somebody: <><circle cx="50" cy="50" r="5" /><path d="M50 22v12M50 66v12M22 50h12M66 50h12" /></>,
};

export const Emblem = ({ look }: { readonly look: GlassLook }): ReactElement => (look === 'sos' ? <b className="sos">SOS</b> : <svg className="emblem" viewBox="0 0 100 100" aria-hidden="true">{SIGNS[look]}</svg>);
