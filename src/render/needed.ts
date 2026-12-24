import type { Texture } from 'pixi.js';
import { WARHEADS } from '@game/barrage';
import { isWar } from '@game/raid';
import type { GameState } from '@game/state';
import type { Art, Turning } from './art';

/** The sheets that a game may need for a fight: one for every hull that is built or on order, for everybody who may come, and for whatever a silo can throw. Asking for one fetches it. */
export function neededFor(state: GameState, art: Pick<Art, 'turning' | 'strip'>): (readonly Texture[])[] {
  const { fleet, barrage, belt, rocks } = state, sheets = new Set<Turning>(['blast', 'raider', 'hauler', fleet.flagship.hull]);
  for (const { hull } of fleet.ships) sheets.add(hull);
  for (const { owner } of belt.map) if (owner === 'hollum') sheets.add('odo'); else if (owner === 'grund') sheets.add('grund');
  if (fleet.contempt !== null) sheets.add('contempt');
  const silos = barrage.annex !== null || rocks.some(({ buildings }) => buildings.some(({ kind }) => kind === 'silo'));
  if (silos) for (const warhead of WARHEADS) sheets.add(warhead);
  return [...[...sheets].map((name) => art.turning(name)), ...(isWar(state) ? [art.strip('trail', 8)] : []), ...(silos ? [art.strip('fire', 8)] : [])];
}
