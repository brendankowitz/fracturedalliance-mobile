import type { BeltRock, RockLook } from '@game/belt';
import type { Rival } from '@game/state';

/** Where each picture in design/art is. Naming one costs nothing: it is only fetched when something shows it. Kept apart from the renderer, so the interface can use one without the other. */
const FILES = import.meta.glob<string>(['../../design/art/*.webp', '../../design/art/sky-*.jpg'], { eager: true, query: '?url', import: 'default' });

/** The first bakes were named before the ores were. */
export const ORE_FILE: Readonly<Record<string, string>> = { greyline: 'selenium', ember: 'asteros', verdite: 'crystalite', nightglass: 'quazinc', ice: 'ice' };
/** The skies that a local condition brings. The others keep the usual one. */
export const skyOf = (condition: string | null): string => (condition === 'dust' || condition === 'frost' ? `sky-${condition}` : 'sky-home');
export const seamArt = (seam: string): string => `seam-${ORE_FILE[seam] ?? seam}`;

/** The picture of a rock on the map and on its cards. Whoever lives on one has made it theirs, but the courthouse is still the courthouse, and the harbour the harbour. */
export const mapArt = ({ look, owner }: Pick<BeltRock, 'look' | 'owner'>): MapArt => (owner === null || owner === 'us' || look === 'map-tribunal' || look === 'map-harbour' ? look : `map-${owner}`);
export type MapArt = RockLook | `map-${Rival}`;

export function urlOf(name: string): string {
  const url = FILES[`../../design/art/${name}.webp`] ?? FILES[`../../design/art/${name}.jpg`];
  if (url === undefined) throw new Error(`No art called ${name}`);
  return url;
}
