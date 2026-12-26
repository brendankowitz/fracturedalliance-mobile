/** What a player does at the court, once the contract's own goal is met: with ships and with missiles, by somebody who has understood it and by somebody who has not. */
import { ahead, fallOf, foresee, greatShield, grounded, loadCost, loadedNow, siloRoom, silos, WARHEADS, type Warhead } from '@game/barrage';
import { CELLS, ground } from '@game/board';
import { canBuild } from '@game/colony';
import { BUILD_TICKS } from '@game/content';
import { craftAt, isReady, mendCost, sailors, stuck } from '@game/fleet';
import { createRng } from '@game/rng';
import { colonyAt, isEnemy, type Colony, type GameState } from '@game/state';
import { apply } from '@game/step';
import { misdrawn } from '@game/storm';
import { mason } from './captain';
import { neededFirst } from './player';

export interface Stormed { /** The tick of the choice. */ from: number | null; /** Fleets or barrages sent. */ sent: number; /** Ticks our ships were over the court. */ fought: number; refused: number }
export type Player = (state: GameState, court: Colony, count: Stormed) => void;
/** Storms as soon as there is a choice, does as the player does, and reads the record. */
export function storming(player: Player, count: Stormed): (state: GameState) => void {
  return (state) => {
    const court = colonyAt(state, state.storm.rock ?? NaN);
    if (court === undefined) return;
    if (state.storm.phase === 'choice') { count.from ??= state.tick; apply(state, { type: 'stormCourt' }); }
    if (court.ships.some(({ side }) => side === 'us')) count.fought += 15;
    if (state.storm.phase === 'guard') player(state, court, count);
    if (state.storm.phase === 'open' && court.ships.length === 0) apply(state, { type: 'readRecord' });
  };
}
const send = (state: GameState, court: Colony, count: Stormed): void => { if (stuck(state, 0, court.rock) === null) { apply(state, { type: 'sendFleet', from: 0, to: court.rock }); count.sent += 1; } };

/** Mends everybody first, sends them together, marks whoever is hurt already, and looses the racks at each half as it comes. */
export const commodore: Player = (state, court, count) => {
  const here = craftAt(state, 0);
  for (const craft of here) if (isReady(state, craft) && craft.whole < 1 && state.credits >= mendCost(craft)) apply(state, { type: 'mendShip', ship: craft.id });
  if (state.fleet.ships.every((craft) => craft.at === 0 && isReady(state, craft) && craft.whole > 0.9)) send(state, court, count);
  const foes = court.ships.filter((ship) => isEnemy(court, ship) !== (ship.side !== 'us') && ship.y > -400), weak = [...foes].sort((a, b) => a.hp - b.hp)[0];
  if (weak !== undefined && court.focus === null) apply(state, { type: 'focus', rock: court.rock, ship: weak.id });
  if (foes.length >= 2 && court.ships.some(({ side, racks }) => side === 'us' && racks > 0)) apply(state, { type: 'fireRacks', rock: court.rock });
};
/** Sends whatever can fly, as it is, and then watches. Whoever has nothing left but Late Fee buys a plain fighter now and then. */
export const amateur: Player = (state, court, count) => { if (state.fleet.ships.length < 3 && state.credits >= 400) apply(state, { type: 'buildShip', rock: 0, hull: 'fighter', parts: ['gun'] }); if (sailors(state, 0).length > 0) send(state, court, count); };

const LINES: readonly (readonly [number, number])[] = Array.from({ length: CELLS * CELLS }, (_, n) => [Math.floor(n / CELLS), n % CELLS] as const).filter(([a, b]) => a <= b);
const load = (state: GameState, kind: Warhead): void => { if (state.credits >= loadCost([kind]) + 60) apply(state, { type: 'loadSilo', add: [kind] }); };
const isFlying = (state: GameState): boolean => state.barrage.salvos.some(({ side }) => side === 'us');
/** Whoever sees that no silo runs any more puts up what that takes. */
function rouse(state: GameState): void {
  const [anvil] = state.rocks;
  if (silos(anvil) > 0 || anvil.buildings.some(({ built }) => built < BUILD_TICKS)) return;
  const kind = neededFirst(state, anvil, 'silo') ?? (anvil.buildings.some((b) => b.kind === 'silo') ? 'solar' : 'silo'), cell = Array.from({ length: CELLS }, (_, n) => n).find((n) => canBuild(state, anvil, kind, n));
  if (cell !== undefined) apply(state, { type: 'build', rock: 0, kind, cell });
}
/** Fills the silos, decoys for the shield and for the guns first, then scatter, or blasts while some of it smokes, and takes the best line there is of those that are allowed. */
export function surveyor(): Player {
  const rebuild = mason();
  return (state, court, count) => {
    rebuild(state);
    rouse(state);
    const room = siloRoom(state), loaded = loadedNow(state), smoking = court.buildings.filter((b) => b.hurt).length;
    if (room === 0 || isFlying(state)) return;
    if (loaded < room) { load(state, state.barrage.stock.decoy < greatShield(state, court.rock) + 2 ? 'decoy' : smoking > 1 ? 'blast' : 'scatter'); return; }
    if (grounded(state, court.rock) !== null) return;
    const then = ahead(state), posts = new Set(court.buildings.filter(({ kind }) => kind === 'shield' || kind === 'turret' || kind === 'catcher').map(({ cell }) => cell));
    const falls = LINES.filter(([a, b]) => misdrawn(state, court.rock, ground(a), ground(b)) === null).map(([a, b]) => ({ a, b, shots: fallOf(state.barrage.stock, WARHEADS, ground(a), ground(b)) }));
    // The dozen that look best, and of those the one that does most.
    const likely = falls.map((fall) => ({ ...fall, n: fall.shots.filter(({ cell, warhead }) => warhead !== 'decoy' && posts.has(cell)).length })).sort((x, y) => y.n - x.n).slice(0, 12);
    const worth = (shots: (typeof falls)[number]['shots']): number => { const { flat, hurt } = foresee(state, court.rock, shots, then); return flat.filter((cell) => posts.has(cell)).length * 3 + hurt.filter((cell) => posts.has(cell)).length; };
    const { a, b } = likely.map((fall) => ({ ...fall, n: worth(fall.shots) })).sort((x, y) => y.n - x.n)[0] ?? { a: CELLS - 1, b: CELLS - 1 };
    apply(state, { type: 'barrage', rock: court.rock, from: ground(a), to: ground(b), use: WARHEADS });
    count.sent += 1;
  };
}
/** Draws a line from any building to any other with whatever is loaded, and another when it is refused. */
export function doodler(seed: number): Player {
  const rng = createRng(seed), rebuild = mason();
  return (state, court, count) => {
    rebuild(state);
    rouse(state);
    if (siloRoom(state) === 0 || isFlying(state)) return;
    if (loadedNow(state) < siloRoom(state)) { load(state, rng.next() < 0.5 ? 'blast' : 'scatter'); return; }
    if (grounded(state, court.rock) !== null) return;
    const any = (): number => court.buildings[Math.floor(rng.next() * court.buildings.length)]?.cell ?? 0, before = loadedNow(state);
    apply(state, { type: 'barrage', rock: court.rock, from: ground(any()), to: ground(any()), use: WARHEADS });
    if (loadedNow(state) === before) count.refused += 1; else count.sent += 1;
  };
}
