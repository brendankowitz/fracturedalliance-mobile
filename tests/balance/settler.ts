/** A player for contracts with a map: tends Anvil, sends Late Fee out, settles the first rock with nightglass and ships it home. */
import { CELLS, distance } from '@game/board';
import { homes, lateFee, scoutTrip, settleTrip } from '@game/belt';
import { canBuild, fits, lacking } from '@game/colony';
import { DAY, ORES, type Kind } from '@game/content';
import { freightTrip } from '@game/freight';
import type { Command } from '@game/systems';
import { apply, step } from '@game/step';
import { dayOf, underAttack, type Colony, type GameState } from '@game/state';
import { hauler } from '@game/trade';
import { makeDo, worth, BALANCED } from './player';

export interface Manner {
  /** What goes up on Anvil, in order. */
  readonly list: readonly Kind[];
  /** Days it takes to notice that something can be done. */
  readonly pause: number;
  /** The day the first scout goes out, and the first settlers may. */
  readonly scouts: number;
  readonly settles: number;
  /** Whatever else they do each time they look. */
  readonly also?: (state: GameState) => void;
  /** Called every time they look, before anything else. */
  readonly watch?: (state: GameState) => void;
}
export const SENSIBLE: Manner = { list: BALANCED, pause: 1, scouts: 3, settles: 1 };
export const SLOW: Manner = { list: BALANCED, pause: 2.5, scouts: 14, settles: 40 };
/** Runs a good colony, and never looks at the map. */
export const CARELESS: Manner = { list: BALANCED, pause: 1, scouts: Infinity, settles: Infinity };

export interface Settled { readonly state: GameState; readonly day: number; readonly settled: number | null; readonly claimed: number | null; readonly robbed: number }

/** Plays until the contract ends, or until a chosen tick. */
export function settle(state: GameState, { list, pause, scouts, settles, also, watch }: Manner, until = Infinity): Settled {
  const queue = [...list], [anvil] = state.rocks;
  let ready = 0, settled: number | null = null, claimed: number | null = null, robbed = 0;
  const build = (colony: Colony, kind: Kind, good: (cell: number) => number): boolean => {
    const cell = Array.from({ length: CELLS }, (_, n) => n).filter((n) => fits(state, colony, kind, n)).sort((a, b) => good(b) - good(a))[0];
    if (cell === undefined || !canBuild(state, colony, kind, cell)) return false;
    apply(state, { type: 'build', rock: colony.rock, kind, cell });
    return true;
  };
  const act = (command: Command): void => { apply(state, command); };
  while (state.result === null && state.tick < until) {
    for (const event of step(state)) {
      if (event.type === 'settled') settled ??= dayOf(state);
      if (event.type === 'claimed') claimed ??= dayOf(state);
      if (event.type === 'robbed') robbed += 1;
    }
    if (state.tick % 15 !== 0) continue;
    watch?.(state);
    if (hauler(state).docked) for (const ore of ORES) act({ type: 'load', rock: 0, ore, crates: 5 });
    for (const colony of homes(state)) {
      for (const b of colony.buildings) if (b.hurt) act({ type: 'repair', rock: colony.rock, cell: b.cell });
      if (underAttack(colony) !== colony.alert) act({ type: 'alert', rock: colony.rock });
    }
    // It stays at home while raiders lie in wait, unless it was away before they came.
    for (const route of state.belt.routes) if (route.held !== (state.belt.ambush?.route === route.id)) act({ type: 'hold', route: route.id });
    const here = state.belt.map[0], violet = state.belt.map.filter((r) => r.seen && r.owner === null && r.rich.includes('nightglass')), second = homes(state).find((c) => c.rock !== 0);
    if (here === undefined) continue;
    const near = (a: { id: number; x: number; y: number }, b: { x: number; y: number }): number => distance(a, here) - distance(b, here);
    if (dayOf(state) >= scouts && violet.length === 0 && second === undefined && lateFee(state) === undefined) {
      const next = state.belt.map.filter((r) => !r.seen).sort(near)[0];
      if (next !== undefined && scoutTrip(state, 0, next.id).trouble === null) act({ type: 'scout', rock: 0, to: next.id });
    }
    // The second rock comes before anything else on the list.
    ready += 15;
    if (ready < pause * DAY) continue;
    const goal = violet.sort(near)[0], sent = state.belt.journeys.some(({ kind, side }) => kind === 'settlers' && side === 'us');
    if (second === undefined && !sent && goal !== undefined && dayOf(state) >= settles) {
      if (settleTrip(state, 0, goal.id).trouble === null) { act({ type: 'settle', rock: 0, to: goal.id }); ready = 0; continue; }
      if (anvil.people >= 6) continue;
    }
    if (second !== undefined) {
      const mines = second.buildings.filter((b) => b.kind === 'mine').length;
      if (mines < Math.min(2, Math.floor(second.people / 2))) { if (build(second, 'mine', (cell) => (second.site.seams[cell] === 'nightglass' ? 9 : 0))) ready = 0; continue; }
      if (state.belt.routes.length === 0) { if (freightTrip(state, second.rock, 0, 'ore').trouble === null) { act({ type: 'freight', rock: second.rock, to: 0, cargo: 'ore' }); ready = 0; } continue; }
    }
    also?.(state);
    makeDo(state, queue);
    const kind = queue[0];
    if (kind === undefined) continue;
    if (lacking(state, anvil, kind) !== null) continue;
    build(anvil, kind, (cell) => worth(anvil, kind, cell));
    queue.shift();
    ready = 0;
  }
  return { state, day: dayOf(state), settled, claimed, robbed };
}
