/** What is left at the end of the new story: four chairs round one table before a harbour with all its lamps on, or one chair before a dark one. */
import type { ReactElement } from 'react';
import type { End } from '@game/harbour';
import { urlOf } from '@render/pictures';
import table from '../../../design/art/harbour.json';
import './last.css';

/** The picture of the harbour as its lamps are measured on it, and the sheet that they are all on, one below the other. */
const HARBOUR = { wide: 480 * table.density, high: 540 * table.density }, SHEET = { wide: 476, high: 2524 };
const share = (part: number, whole: number): string => `${String((part / whole) * 100)}%`;
const LAMPS = Object.entries(table.lights).map(([name, [left = 0, top = 0, wide = 0, high = 0, from = 0]]) => ({
  name, style: { left: share(left, HARBOUR.wide), top: share(top, HARBOUR.high), width: share(wide, HARBOUR.wide), height: share(high, HARBOUR.high), backgroundSize: `${share(SHEET.wide, wide)} auto`, backgroundPosition: `0 ${share(from, SHEET.high - high)}` },
}));

export function LastPicture({ end }: { readonly end: End }): ReactElement {
  const lit = end === 'choice';
  return (
    <div className={`last-scene ${end}`} aria-hidden="true" data-testid={`scene-${end}`} style={{ backgroundImage: `url(${urlOf('sky-home')})` }}>
      <div className="all">
        <div className="shore">
          <img src={urlOf('harbour')} alt="" />
          {lit && <><img src={urlOf('harbour-welcome')} alt="" />{LAMPS.map(({ name, style }) => <i key={name} style={{ ...style, backgroundImage: `url(${urlOf('harbour-lights')})` }} />)}</>}
        </div>
        <img className="chairs" src={urlOf(lit ? 'last-four' : 'last-one')} alt="" />
      </div>
    </div>
  );
}
