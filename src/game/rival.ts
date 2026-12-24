/** The rocks of rivals: the same buildings, turrets and shields as ours, but no economy behind them. */
import { CELLS, COMMAND_CELL, touches } from './board';
import { beltRock, siteOf } from './belt';
import { fits } from './colony';
import { BUILD_TICKS, DAY, type Kind } from './content';
import { createRng, mixSeed } from './rng';
import { newBuilding, newColony, type Colony, type GameState, type Rival } from './state';

const EVERYONE: readonly Kind[] = ['solar', 'solar', 'mine', 'habitat', 'life', 'vault'];
/** What each step of strength adds to the one before. */
const STRONGER: readonly (readonly Kind[])[] = [['turret'], ['turret', 'refinery'], ['shield', 'habitat'], ['turret', 'turret', 'vault'], ['turret', 'shield', 'solar']];
/** Days between two repairs. */
const REPAIR_DAYS = 5;

/** A rival's colony, fully built, for a rock on the map. `strength` goes from 1 to 5. */
export function newRival(state: GameState, rock: number, who: Rival, strength: number): Colony {
  const place = beltRock(state, rock);
  if (place === undefined) throw new Error(`No rock ${rock} on the map`);
  const rng = createRng(mixSeed(state.seed, 1000 + rock)), colony = newColony(rock, who, siteOf(state, place), 0, state.nextId);
  state.nextId += 1;
  for (const kind of [...EVERYONE, ...STRONGER.slice(0, strength).flat()]) {
    const open = Array.from({ length: CELLS }, (_, cell) => cell).filter((cell) => fits(state, colony, kind, cell));
    // Whatever defends stands close to what it defends.
    const near = open.filter((cell) => touches(cell, COMMAND_CELL)), from = (kind === 'turret' || kind === 'shield') && near.length > 0 ? near : open;
    const cell = from[Math.floor(rng.next() * from.length)];
    if (cell === undefined) continue;
    colony.buildings.push(newBuilding(state.nextId, kind, cell, BUILD_TICKS));
    state.nextId += 1;
  }
  return colony;
}

/** Mends one damaged building every few days, for as long as there is a command centre to order it. */
export function rebuild(state: GameState, colony: Colony): void {
  if (state.tick % (REPAIR_DAYS * DAY) !== 0 || !colony.buildings.some((b) => b.kind === 'command')) return;
  const hurt = colony.buildings.find((b) => b.hurt);
  if (hurt !== undefined) hurt.hurt = false;
}
