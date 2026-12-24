/** What a player does with ships and missiles, on top of the shopping list in player.ts. */
import { ahead, fallOf, foresee, greatShield, grounded, loadCost, loadedNow, siloRoom, WARHEADS, type Warhead } from '@game/barrage';
import { ground } from '@game/board';
import { craftAt, isReady, MOST_SHIPS, mendCost, shipCost } from '@game/fleet';
import type { Kind } from '@game/content';
import type { CraftHull, Part } from '@game/hulls';
import { canBuild } from '@game/colony';
import { at, dayOf, type Colony, type GameState } from '@game/state';
import { apply } from '@game/step';

/** A colony that earns well before it builds ships, and one that pays for silos. */
export const COLONY: readonly Kind[] = ['mine', 'mine', 'solar', 'vault', 'habitat', 'mine', 'solar', 'water', 'life', 'mine', 'solar', 'vault', 'refinery', 'solar', 'turret'];
export const SILOS: readonly Kind[] = ['mine', 'mine', 'solar', 'habitat', 'solar', 'mine', 'water', 'life', 'turret', 'habitat', 'solar', 'mine', 'solar', 'refinery', 'silo', 'solar', 'silo', 'turret', 'shield', 'solar', 'silo'];

export type Order = readonly [CraftHull, readonly Part[]];
/** Builds ships in this order once the colony stands, mends them, and fires racks while the gunship's vents are open. */
export function admiral(orders: readonly Order[], { after = 6, minds = true }: { readonly after?: number; readonly minds?: boolean } = {}): (state: GameState) => void {
  const queue = [...orders], rebuild = mason();
  return (state) => {
    rebuild(state);
    const [anvil] = state.rocks, next = queue[0];
    if (next !== undefined && anvil.buildings.length >= after && state.fleet.ships.length < MOST_SHIPS && state.credits >= shipCost(...next) + 40) {
      apply(state, { type: 'buildShip', rock: 0, hull: next[0], parts: next[1] });
      queue.shift();
    }
    for (const craft of craftAt(state, 0)) if (isReady(state, craft) && craft.whole < 0.7 && state.credits >= mendCost(craft)) apply(state, { type: 'mendShip', ship: craft.id });
    const boss = anvil.ships.find((ship) => ship.hull === 'contempt');
    if (minds && boss !== undefined && boss.vent > 80 && anvil.ships.some((ship) => ship.side === 'us' && ship.racks > 0)) apply(state, { type: 'fireRacks', rock: 0 });
    if (minds && boss !== undefined && anvil.focus !== boss.id) apply(state, { type: 'focus', rock: 0, ship: boss.id });
  };
}

const LINES: readonly (readonly [number, number])[] = Array.from({ length: 36 * 36 }, (_, n) => [Math.floor(n / 36), n % 36]);
/** Puts back whatever was flattened, power first. */
export function mason(): (state: GameState) => void {
  const plan = new Map<number, Kind>();
  return (state) => {
    const [anvil] = state.rocks;
    for (const b of anvil.buildings) plan.set(b.cell, b.kind);
    const lost = [...plan].filter(([cell]) => at(anvil, cell) === undefined).sort((a, b) => Number(b[1] === 'solar') - Number(a[1] === 'solar'));
    const [cell, kind] = lost.find((entry) => canBuild(state, anvil, entry[1], entry[0])) ?? [];
    if (cell !== undefined && kind !== undefined) apply(state, { type: 'build', rock: 0, kind, cell });
  };
}

/** Knows what the great shield stops: that many decoys, then scatter while little smokes, and blasts once enough does. Waits until enough gets through. */
export function strategist(): (state: GameState) => void {
  const rebuild = mason();
  return (state) => {
    rebuild(state);
    const target = state.rocks.find((colony) => colony.owner !== 'us'), room = siloRoom(state), loaded = loadedNow(state);
    if (target === undefined || room === 0) return;
    const stops = greatShield(state, target.rock), smoking = target.buildings.filter((b) => b.hurt).length;
    if (room - stops < 6) return;
    if (loaded < room) {
      const add: Warhead = state.barrage.stock.decoy < stops + 1 ? 'decoy' : smoking >= 4 && loaded % 3 !== 0 ? 'blast' : 'scatter';
      if (state.credits >= loadCost([add]) + 100) apply(state, { type: 'loadSilo', add: [add] });
      return;
    }
    if (grounded(state, target.rock) !== null || state.barrage.salvos.some(({ side }) => side === 'us')) return;
    const [a, b] = best(state, target);
    apply(state, { type: 'barrage', rock: target.rock, from: ground(a), to: ground(b), use: WARHEADS });
  };
}

/** Fills the silos, and fires along the best line there is as soon as they are full. The first barrage is wide, to leave the rock smoking, and the next ones hit hard. */
export function gunner(wide: readonly Warhead[], hard: readonly Warhead[], { looks = true, waits = 1 }: { readonly looks?: boolean; readonly waits?: number } = {}): (state: GameState) => void {
  const rebuild = mason();
  return (state) => {
    rebuild(state);
    const room = siloRoom(state), loaded = loadedNow(state), target = state.rocks.find((colony) => colony.owner !== 'us');
    if (target === undefined || room < (dayOf(state) < 115 ? waits : 1)) return;
    const smoking = target.buildings.filter((b) => b.hurt).length, mix = smoking >= 5 ? hard : wide, warhead = mix[loaded % mix.length] ?? 'blast';
    if (loaded < room && state.credits >= loadCost([warhead]) + 100) { apply(state, { type: 'loadSilo', add: [warhead] }); return; }
    if (loaded < Math.min(room, waits) || grounded(state, target.rock) !== null || state.barrage.salvos.some(({ side }) => side === 'us')) return;
    const line = looks ? best(state, target) : [0, 35] as const;
    apply(state, { type: 'barrage', rock: target.rock, from: ground(line[0]), to: ground(line[1]), use: WARHEADS });
  };
}
function best(state: GameState, target: Colony): readonly [number, number] {
  const then = ahead(state), stands = new Set(then.rocks.flatMap((colony) => (colony.rock === target.rock ? colony.buildings.map((b) => b.cell) : [])));
  const worth = ([a, b]: readonly [number, number]): number => { const { flat, hurt } = foresee(state, target.rock, fallOf(state.barrage.stock, WARHEADS, ground(a), ground(b)), then); return flat.length * 3 + hurt.length; };
  return LINES.filter(([a, b]) => a <= b && stands.has(a) && stands.has(b)).map((line) => ({ line, n: worth(line) })).sort((x, y) => y.n - x.n)[0]?.line ?? [0, 35];
}
