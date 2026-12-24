/** A captain or a rival, put together from the pieces they were baked in, and alive. At rest they are one picture again. */
import { useEffect, useRef, useState, type CSSProperties, type ReactElement } from 'react';
import { urlOf } from '@render/pictures';
import table from '../../../design/art/figures.json';
import { enliven, type FigureId } from './alive';
import './figure.css';

type Place = readonly [x: number, y: number, wide: number, high: number, sheetX: number, sheetY: number];
interface Baked { readonly size: readonly [wide: number, high: number]; readonly frame: readonly [wide: number, high: number]; readonly parts: Readonly<Record<string, Place>> }
export const FIGURES = table as unknown as Readonly<Record<FigureId, Baked>>;

/** What stays with the shoulders. Everything else goes with the head. Each list is from the back to the front. */
const CHEST = ['body', 'collar', 'scarf', 'leaves', 'sprout', 'lock', 'lit'], HEAD = ['head', 'left', 'right', 'peek', 'focus1', 'focus2', 'flash1', 'flash2', 'twitch1', 'twitch2', 'glow', 'sweep1', 'sweep2', 'glint', 'wink', 'half', 'shut', 'monocle', 'hat', 'lamp', 'tag', 'feeler1', 'feeler2'];
/** What is only seen while something happens. */
const PASSING = new Set(['left', 'right', 'peek', 'focus1', 'focus2', 'flash1', 'flash2', 'twitch1', 'twitch2', 'glow', 'sweep1', 'sweep2', 'glint', 'wink', 'half', 'shut', 'sprout', 'lit']);
/** Where a piece turns, as a share of the whole picture: where the scarf is tied, where the chain holds the lock. */
const TURNS: Readonly<Record<string, readonly [x: number, y: number]>> = {
  scarf: [0.595, 0.753], leaves: [0.25, 0.797], sprout: [0.256, 0.785], lock: [0.5, 0.857], lit: [0.5, 0.857], tag: [0.307, 0.312],
  collar: [0.5, 0.8], feeler1: [0.385, 0.306], feeler2: [0.615, 0.306], monocle: [0.405, 0.46], hat: [0.5, 0.31], lamp: [0.5, 0.31],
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

export function Figure({ who, habit = true, still = false }: {
  readonly who: FigureId;
  /** Shows what is special about them now and then. */
  readonly habit?: boolean;
  /** Neither blinks nor looks aside. */
  readonly still?: boolean;
}): ReactElement {
  const face = useRef<HTMLDivElement>(null), baked = FIGURES[who], picture = urlOf(`figure-${who}`);
  // Nobody breathes in step with their neighbour.
  const [own] = useState(() => ({ '--pace': 0.85 + Math.random() * 0.35, '--phase': Math.random() }) as CSSProperties);
  useEffect(() => (still || face.current === null ? undefined : enliven(face.current, who, habit)), [who, habit, still]);
  const pieces = (names: readonly string[]): ReactElement[] => names.flatMap((name) => {
    const place = baked.parts[name];
    return place === undefined ? [] : [<i key={name} data-piece={name} className={PASSING.has(name) ? 'passing' : undefined} style={placed(baked, name, place, picture)} />];
  });
  return (
    <div ref={face} className="figure" style={own} aria-hidden="true">
      <div className="chest">{pieces(CHEST)}</div>
      <div className="neck"><div className="nod"><div data-piece="bob">{pieces(HEAD)}</div></div></div>
    </div>
  );
}
