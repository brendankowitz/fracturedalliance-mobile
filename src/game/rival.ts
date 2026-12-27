/** The rocks of rivals: the same buildings, turrets and shields as ours, but no economy behind them. */
import { CELLS, COMMAND_CELL, touches } from './board';
import { beltRock, siteOf } from './belt';
import { fits } from './colony';
import { BUILD_TICKS, DAY, type Kind } from './content';
import { newWarship } from './hulls';
import { isWar } from './raid';
import { createRng, mixSeed, type Rng } from './rng';
import { contractOf, newBuilding, newColony, type Colony, type GameState, type Rival, type Ship } from './state';
import { isTurret, shootsShips } from './turrets';

const EVERYONE: readonly Kind[] = ['solar', 'solar', 'mine', 'habitat', 'life', 'vault'];
/** The same where they may be attacked, so that there is something to attack. */
const AT_WAR: readonly Kind[] = ['solar', 'solar', 'mine', 'mine', 'habitat', 'life', 'vault'];
/** What each people cannot live without. */
const OWN: Readonly<Record<Rival, readonly Kind[]>> = { kryll: ['habitat', 'solar'], hollum: ['vault', 'refinery'], grund: ['water', 'habitat'] };
/** What each step of strength adds to the one before. */
const STRONGER: readonly (readonly Kind[])[] = [['turret'], ['turret', 'refinery'], ['shield', 'habitat'], ['turret', 'turret', 'vault'], ['turret', 'shield', 'solar']];
/** Days between two repairs. */
const REPAIR_DAYS = 5;

/** A rival's colony, fully built, for a rock on the map. `strength` goes from 1 to 5. */
export function newRival(state: GameState, rock: number, who: Rival, strength: number): Colony {
  const place = beltRock(state, rock);
  if (place === undefined) throw new Error(`No rock ${rock} on the map`);
  // Nobody has ever dug or built anything there but the harbour itself, which is a picture of its own.
  if (place.look === 'map-harbour') { state.nextId += 1; return newColony(rock, who, { seams: Array<null>(CELLS).fill(null), craters: [] }, 0, state.nextId - 1); }
  const rng = createRng(mixSeed(state.seed, 1000 + rock)), colony = newColony(rock, who, siteOf(state, place), 0, state.nextId);
  state.nextId += 1;
  settle(state, colony, [...(isWar(state) ? [...AT_WAR, ...OWN[who]] : EVERYONE), ...STRONGER.slice(0, strength).flat()], rng);
  return colony;
}
function settle(state: GameState, colony: Colony, kinds: readonly Kind[], rng: Rng): void {
  for (const kind of kinds) {
    const open = Array.from({ length: CELLS }, (_, cell) => cell).filter((cell) => fits(state, colony, kind, cell));
    // Whatever defends stands close to what it defends. In a war turrets stand apart, so that one warhead does not take two.
    const others = colony.buildings.filter(isTurret), apart = open.filter((cell) => !others.some((b) => touches(b.cell, cell)));
    const near = isTurret({ kind }) && isWar(state) ? apart : isTurret({ kind }) || kind === 'shield' ? open.filter((cell) => touches(cell, COMMAND_CELL)) : open, from = near.length > 0 ? near : open;
    const cell = from[Math.floor(rng.next() * from.length)];
    if (cell === undefined) continue;
    colony.buildings.push(newBuilding(state.nextId, kind, cell, BUILD_TICKS));
    state.nextId += 1;
  }
}
/** Makes a rock the Annex: silos to fire from, and a missile catcher against ours where one of its turrets was. Its great shield (barrage.ts) keeps the first things that anybody loads out. */
export function arm(state: GameState, colony: Colony): void {
  const gun = colony.buildings.findIndex(isTurret), old = colony.buildings[gun];
  if (old !== undefined) colony.buildings[gun] = { ...old, kind: 'catcher' };
  settle(state, colony, ['silo', 'silo'], createRng(mixSeed(state.seed, 2000 + colony.rock)));
}

/** The ships that come up to meet an attack, for as long as somebody gives the order. */
export function garrison(state: GameState, colony: Colony): Ship[] {
  const { owner } = colony, turrets = colony.buildings.filter((b) => shootsShips(b) && b.on).length;
  if (owner === 'us' || !hasCommand(colony)) return [];
  // Whoever is at war already has more ships ready.
  const ready = contractOf(state).sides?.guards ?? 0;
  return Array.from({ length: 1 + ready + Math.floor(turrets / 2) }, (_, n) => newWarship(state, owner, 'raider', { x: (n - 0.5) * 80, y: -470 - n * 40, heading: Math.PI / 2 }));
}
const hasCommand = (colony: Colony): boolean => colony.buildings.some((b) => b.kind === 'command');

/** Mends one damaged building every few days, for as long as there is a command centre to order it. */
export function rebuild(state: GameState, colony: Colony): void {
  if (state.tick % (REPAIR_DAYS * DAY) !== 0 || !hasCommand(colony)) return;
  const hurt = colony.buildings.find((b) => b.hurt);
  if (hurt !== undefined) hurt.hurt = false;
}
