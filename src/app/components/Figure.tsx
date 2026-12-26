/** A captain or a rival, put together from the pieces they were baked in, and alive. */
import { useEffect, useRef, useState, type CSSProperties, type ReactElement } from 'react';
import { CHEST, FIGURES, HEAD, PASSING, type Baked, type FigureId, type Place } from '@render/figures';
import { urlOf } from '@render/pictures';
import { enliven } from './alive';
import './figure.css';

/** Where a piece turns, as a share of the whole picture: where the scarf is tied, where the chain holds the lock. */
const TURNS: Readonly<Record<string, readonly [x: number, y: number]>> = {
  scarf: [0.595, 0.753], leaves: [0.25, 0.797], sprout: [0.256, 0.785], lock: [0.5, 0.857], lit: [0.5, 0.857], tag: [0.307, 0.312],
  collar: [0.5, 0.8], coat: [0.67, 0.76], hand: [0.09, 1.04], feeler1: [0.385, 0.306], feeler2: [0.615, 0.306], monocle: [0.405, 0.46], hat: [0.5, 0.31], lamp: [0.5, 0.31],
};
const part = (share: number): string => `${(share * 100).toFixed(3)}%`;

/** One piece of the sheet, where it belongs in the picture. */
function placed({ size: [across, down], frame: [wide, high] }: Baked, name: string, [x, y, w, h, sheetX, sheetY]: Place, picture: string): CSSProperties {
  const [turnX, turnY] = TURNS[name] ?? [0.5, 0.77];
  return {
    left: part(x / wide), top: part(y / high), width: part(w / wide), height: part(h / high), transformOrigin: `${part((turnX * wide - x) / w)} ${part((turnY * high - y) / h)}`,
    backgroundImage: `url(${picture})`, backgroundSize: `${part(across / w)} ${part(down / h)}`, backgroundPosition: `${part(sheetX / Math.max(1, across - w))} ${part(sheetY / Math.max(1, down - h))}`,
  };
}

export function Figure({ who, habit = true, stares = false, talks = false, name }: {
  readonly who: FigureId;
  /** Shows what is special about them now and then. */
  readonly habit?: boolean;
  /** Neither blinks nor looks aside, and leans in. */
  readonly stares?: boolean;
  /** Moves their mouth, which only Wren can. */
  readonly talks?: boolean;
  /** Said until the picture is there, which may be never. */
  readonly name?: string;
}): ReactElement {
  const face = useRef<HTMLDivElement>(null), baked = FIGURES[who], picture = urlOf(`figure-${who}`), [there, setThere] = useState(false);
  useEffect(() => (face.current === null ? undefined : enliven(face.current, who, habit, stares, talks)), [who, habit, stares, talks]);
  const pieces = (names: readonly string[]): ReactElement[] => names.flatMap((piece) => {
    const place = baked.parts[piece];
    return place === undefined ? [] : [<i key={piece} data-piece={piece} className={PASSING.has(piece) ? 'passing' : undefined} style={placed(baked, piece, place, picture)} />];
  });
  return (
    <>
      <div ref={face} className="figure" aria-hidden="true">
        <div data-piece="lean">
          <div data-piece="chest">{pieces(CHEST)}</div>
          <div data-piece="neck"><div data-piece="nod"><div data-piece="bob">{pieces(HEAD)}</div></div></div>
        </div>
      </div>
      {name !== undefined && !there && <span className="faceless">{name}<img src={picture} alt="" hidden onLoad={() => { setThere(true); }} /></span>}
    </>
  );
}
