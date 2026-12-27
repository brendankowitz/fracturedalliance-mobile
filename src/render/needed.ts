import type { Texture } from 'pixi.js';
import { LAUNCH, WARHEADS } from '@game/barrage';
import { DAY, type Kind } from '@game/content';
import { isWar } from '@game/raid';
import { isPatches } from '@game/patches';
import { contractOf, type GameState } from '@game/state';
import { hauler } from '@game/trade';
import { hasPlans } from '@game/turrets';
import type { Art, Turning } from './art';
import { gunOf } from './guns';
import { ARRIVE, haulerPose } from './paths';

/** The biggest sheets come and go. These may be seen within the next day or so, and the graphics chip needs them only then. */
function soonIn(state: GameState): Set<Turning> {
  const { fleet: { contempt }, barrage: { stock }, belt: { journeys }, rocks } = state, soon = new Set<Turning>();
  // While our missiles are on their way everybody looks at the other rock, which has a sky and a ground of its own to hold.
  const looksAway = journeys.some((journey) => journey.kind === 'missiles' && journey.side === 'us' && state.tick - journey.left > LAUNCH.climb + LAUNCH.apart * journey.load.shots.length) || rocks.some(({ rock, missiles }) => rock !== 0 && missiles.length > 0);
  if (!looksAway && (haulerPose(state, 0) !== null || hauler(state).ticks < ARRIVE + DAY)) soon.add('docking');
  // It is on its way or here, or we are going to where it sleeps.
  if (contempt !== null && contempt.hp > 0 && (contempt.next === null || journeys.some(({ kind, to }) => kind === 'fleet' && to === contempt.lair) || rocks.some(({ rock, ships }) => rock === contempt.lair && ships.length > 0))) soon.add('contempt');
  const { gunship = Infinity } = contractOf(state), day = state.tick / DAY + 1;
  // It goes by, and in the end it waits for somebody.
  if (state.result === 'won' ? gunship < Infinity : day > gunship - 1 && day < gunship + 3) soon.add('contempt');
  for (const warhead of WARHEADS) if (stock[warhead] > 0) soon.add(warhead);
  for (const { missiles } of rocks) for (const { warhead } of missiles) soon.add(warhead);
  for (const journey of journeys) if (journey.kind === 'missiles') for (const { warhead } of journey.load.shots) soon.add(warhead);
  return soon;
}

/** One sheet, and whether it is soon to be seen. The others are only fetched, so that they are on the phone in time. */
export interface Needed { readonly frames: readonly Texture[]; readonly soon: boolean }
/** The sheets that a game may need for a fight: one for every hull that is built or on order, for everybody who may come, and for whatever a silo can throw. Asking for one fetches it. */
export function neededFor(state: GameState, art: Pick<Art, 'turning' | 'strip'>): Needed[] {
  const { fleet, barrage, belt, rocks } = state, sheets = new Set<Turning>(['blast', 'raider', 'docking', fleet.flagship.hull]);
  for (const { hull } of fleet.ships) sheets.add(hull);
  for (const { owner } of belt.map) if (owner === 'hollum') sheets.add('odo'); else if (owner === 'grund') sheets.add('grund');
  if (isPatches(state)) for (const name of ['odo', 'grund', 'helion', 'freighter'] as const) sheets.add(name);
  // Those that are only seen in passing.
  const { gunship, guest } = contractOf(state);
  if (fleet.contempt !== null || gunship !== undefined) sheets.add('contempt');
  if (guest !== undefined) sheets.add('odo');
  // What stands on any rock, and what could soon stand on ours. The second is only fetched: a turret's sheet is among the biggest.
  const standing = new Set<Kind>(rocks.flatMap(({ buildings }) => buildings.map((b) => b.kind))), idle = new Set<Turning>();
  for (const kind of new Set([...standing, ...contractOf(state).buildings.filter((able) => hasPlans(state, able))])) { const head = gunOf(kind)?.head; if (head !== undefined) { sheets.add(head); if (!standing.has(kind)) idle.add(head); } }
  const silos = barrage.annex !== null || rocks.some(({ buildings }) => buildings.some(({ kind }) => kind === 'silo'));
  if (silos) for (const warhead of WARHEADS) sheets.add(warhead);
  const soon = soonIn(state), waits = (name: Turning): boolean => idle.has(name) || name === 'docking' || name === 'contempt' || (name !== 'blast' && WARHEADS.some((warhead) => warhead === name));
  // Ships fire blasts at each other too, in any battle.
  return [
    ...[...sheets].map((name) => ({ frames: art.turning(name), soon: !waits(name) || soon.has(name) })),
    ...(isWar(state) ? [{ frames: art.strip('trail', 8), soon: true }] : []), ...(silos ? [{ frames: art.strip('fire', 8), soon: true }] : []),
  ];
}
