import type { ReactElement } from 'react';

const SHAPES = {
  power: 'M13 3 6 13h5l-1 8 8-11h-6z',
  crew: 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 3.5-7 8-7s8 3 8 7',
  housing: 'M4 11 12 4l8 7v9H4zM10 20v-5h4v5',
  air: 'M3 9h11a3 3 0 1 0-3-3M3 14h15a3 3 0 1 1-3 3M3 19h7',
  water: 'M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z',
  rock: 'M4 14 7 6l7-2 6 6-2 8-8 2zM9 9l3 3M14 9l-2 3 1 4',
  trade: 'M4 8h13l-3-3M20 16H7l3 3',
  scan: 'M12 3a9 9 0 1 0 9 9M12 8a4 4 0 1 0 4 4M12 12l7-7',
  fleet: 'M12 3c3 3 4 7 4 11l4 4H4l4-4c0-4 1-8 4-11zM12 18v3',
  comms: 'M4 5h16v11H11l-5 4v-4H4zM8 9h8M8 12h5',
  pause: 'M8 5v14M16 5v14',
  play: 'M7 4l12 8-12 8z',
  fast: 'M4 5l8 7-8 7zM12 5l8 7-8 7z',
  alert: 'M12 3 2.5 20h19zM12 10v4M12 17v.5',
  burn: 'M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-2 1-4 3-5 0 2 1 3 2 3 1-3 0-6 1-9z',
  everyone: 'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2 20c0-4 2.5-6 6-6s6 2 6 6M14.5 14.3c4-1 7.5 1.2 7.5 5.700',
  menu: 'M4 7h16M4 12h16M4 17h16',
  upright: 'M8 3h8v18H8zM11 18h2',
  archive: 'M4 4h16v5H4zM6 9v11h12V9M10 13h4',
  settings: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4',
  locked: 'M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3',
  licence: 'M5 3h14v18l-7-4-7 4z',
} as const;
export type IconName = keyof typeof SHAPES;

export function Icon({ name }: { readonly name: IconName }): ReactElement {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d={SHAPES[name]} /></svg>;
}
