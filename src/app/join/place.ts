/** The made-up game of the trial: our base, and the Elder's rock as a second colony of ours. */
import { addColony, siteOf } from '@game/belt';
import { storeSize, stored } from '@game/colony';
import { BUILD_TICKS, DAY, ORE, ORES, type Kind } from '@game/content';
import { cellOf } from '@game/board';
import { newGame } from '@game/newGame';
import { newBuilding, newColony, type Colony, type GameState } from '@game/state';
import { newProfile, type Profile } from '@progress/profile';
import { pieceOf } from '@render/joining/pieces';
import type { Mood } from '@render/joining/model';
import { NO_CHARTER, nextCall } from '../story';

/** On Anvil the first row lies along the edge that meets the other rock, and on theirs the last one. */
const OURS: readonly (readonly [Kind, number, number])[] = [
  ['solar', 1, 0], ['habitat', 3, 0], ['habitat', 0, 1], ['turret', 2, 1], ['life', 4, 1], ['solar', 5, 1], ['refinery', 1, 2], ['mine', 0, 3], ['water', 4, 3], ['vault', 3, 3], ['mine', 2, 4], ['solar', 5, 4], ['solar', 3, 5], ['solar', 0, 5], ['engine', 2, 5], ['engine', 5, 5], ['engine', 5, 2],
];
const THEIRS: readonly (readonly [Kind, number, number])[] = [
  ['habitat', 1, 0], ['solar', 3, 0], ['mine', 4, 1], ['habitat', 0, 2], ['refinery', 4, 2], ['vault', 1, 3], ['mine', 5, 3], ['water', 3, 4], ['life', 0, 4], ['habitat', 2, 5], ['solar', 3, 3], ['solar', 5, 5], ['turret', 0, 5], ['solar', 5, 0], ['solar', 2, 1],
];
/** Seconds between two carts. */
const EVERY = 2.6;

/** Puts up what is asked for, with a seam under every mine and ice under the waterworks. */
function settle(state: GameState, colony: Colony, plan: typeof OURS): void {
  const seams = [...colony.site.seams], used = new Set(plan.map(([, i, j]) => cellOf(i, j)));
  seams.forEach((_, cell) => { if (used.has(cell)) seams[cell] = null; });
  let ore = 0;
  for (const [kind, i, j] of plan) {
    const cell = cellOf(i, j);
    if (kind === 'mine') { seams[cell] = (['ember', 'verdite', 'greyline'] as const)[ore % 3] ?? 'ember'; ore += 1; }
    if (kind === 'water') seams[cell] = 'ice';
    colony.buildings.push(newBuilding(state.nextId, kind, cell, BUILD_TICKS));
    state.nextId += 1;
  }
  // The usual craters may lie under a building of the plan.
  Object.assign(colony, { site: { seams, craters: colony.site.craters.filter((cell) => !used.has(cell)) } });
}

export interface Place { readonly state: GameState; readonly ours: Colony; readonly theirs: Colony }
export function newPlace(mood: Mood): Place {
  const state = newGame('3a', 11), [ours] = state.rocks, spot = state.belt.map.find(({ id }) => id !== 0);
  if (spot === undefined) throw new Error('This contract has no map');
  state.rocks = [ours];
  // Nobody comes of their own accord, and nobody counts the days.
  state.raid.sent = Infinity;
  state.rules = { ...state.rules, deadline: Infinity };
  state.credits = 1400;
  state.tick = 3 * DAY;
  // It lies beside Anvil, so nobody is long on the way.
  const [anvil] = state.belt.map;
  Object.assign(spot, { name: 'Kettle', seen: true, find: false, x: (anvil?.x ?? 0) + 5, y: (anvil?.y ?? 0) - 5 });
  const theirs = newColony(spot.id, 'us', siteOf(state, spot), mood === 'asked' ? 12 : 0, state.nextId);
  state.nextId += 1;
  addColony(state, theirs);
  ours.people = 12;
  settle(state, ours, OURS);
  settle(state, theirs, THEIRS);
  theirs.stores.ember = theirs.stores.verdite = 6;
  return { state, ours, theirs };
}

/** A profile that stands in the middle of that game, with every call heard already. It is never written anywhere. */
export function profileFor({ state }: Place): Profile {
  const heard: string[] = [], later = structuredClone(state);
  for (let day = 0; day < 40; day += 1) {
    later.tick = day * DAY;
    for (let call = nextCall(later, heard, NO_CHARTER); call !== null && !heard.includes(call.id); call = nextCall(later, heard, NO_CHARTER)) heard.push(call.id);
  }
  return { ...newProfile(11), contract: state.contract, run: state, heard, flown: true };
}

/**
 * What being one place brings: goods without freight. Whatever is dug over there is carted across to Anvil, crate by
 * crate, as long as there is room. This moves crates between two stores that the game knows, and no rule is bent.
 */
export class Carts {
  #wait = 1;
  update({ state, ours, theirs }: Place, seconds: number): void {
    if (state.result !== null) return;
    this.#wait -= seconds;
    if (this.#wait > 0) return;
    this.#wait = EVERY;
    const ore = [...ORES].sort((a, b) => ORE[b].price - ORE[a].price).find((one) => theirs.stores[one] > 0);
    if (ore === undefined || stored(ours) >= storeSize(ours)) return;
    theirs.stores[ore] -= 1;
    ours.stores[ore] += 1;
    pieceOf(theirs.rock)?.sent.push(ore);
  }
}
