/** Players of the two belts after the new story. One takes care, and the other does the first thing that comes to mind. */
import { CELLS } from '@game/board';
import { canBuild, costToBuild, fits, lacking, oreUnder, roomIn, stored, storeSize, supply, tightest } from '@game/colony';
import { BUILDINGS, DAY, ORES, TICKS_PER_SECOND, type Kind, type Ore } from '@game/content';
import { newGame } from '@game/newGame';
import { crewOf, goAnyway, idleOn, isClosed, stayCost, wantOut } from '@game/owned';
import { isLast, staysHome, SUPPER, type Order } from '@game/patches';
import { canDeepen, drillCost, scenarioSetup } from '@game/quick';
import type { Scenario } from '@game/rules';
import { dayOf, finished, underAttack, type GameState } from '@game/state';
import { apply, step } from '@game/step';
import { askedFor, canBuy, hauler, staysFor } from '@game/trade';
import { isTurret } from '@game/turrets';
import { worth } from './player';

const EVERY = Array.from({ length: CELLS }, (_, cell) => cell);
const have = ({ rocks: [anvil] }: GameState, kind: Kind): number => anvil.buildings.filter((b) => b.kind === kind).length;
const minesOn = ({ rocks: [anvil] }: GameState, ore: Ore): number => anvil.buildings.filter((b) => b.kind === 'mine' && oreUnder(anvil, b.cell) === ore).length;

/** Puts one up on the best square, with what it needs first. Returns whether it could. */
function build(state: GameState, kind: Kind, keep: number, on?: Ore): boolean {
  const [anvil] = state.rocks, why = lacking(state, anvil, kind), plan = supply(state, anvil, true);
  if (why?.includes('power') === true && kind !== 'solar') return build(state, 'solar', keep);
  if (why?.includes('worker') === true || state.credits - costToBuild(state, kind) < keep) return false;
  if (kind === 'habitat' && plan.power - plan.powerUsed < 1) return build(state, 'solar', keep);
  const cell = EVERY.filter((c) => canBuild(state, anvil, kind, c) && (on === undefined || oreUnder(anvil, c) === on)).sort((a, b) => worth(anvil, kind, b) - worth(anvil, kind, a))[0];
  return cell !== undefined && apply(state, { type: 'build', rock: 0, kind, cell }).length > 0;
}
/** More room for people, wherever there is the least of it. */
const grow = (state: GameState, keep: number): boolean => { const need = tightest(supply(state, state.rocks[0], true)); return build(state, need === 'housing' ? 'habitat' : need === 'air' ? 'life' : 'water', keep); };

function mend(state: GameState): void {
  const [anvil] = state.rocks;
  for (const b of anvil.buildings) if (b.hurt) apply(state, { type: 'repair', rock: 0, cell: b.cell });
  if (underAttack(anvil) !== anvil.alert && anvil.buildings.some((b) => isTurret(b) && finished(b))) apply(state, { type: 'alert', rock: 0 });
}

const wantsMore = ({ crates, aboard }: Order): number => crates - aboard;
/** Fills whoever is nearest to staying at home first, and takes the order that can be met before the one that cannot. */
function fillShips(state: GameState): void {
  const { patches: { orders, short }, rocks: [anvil] } = state, last = staysFor(state) <= DAY / 2;
  const all = orders.map((order, n) => ({ order, n, can: anvil.stores[order.ore] >= wantsMore(order), need: order.who === null ? 9 : staysHome(state, order.who) ? 1 : isLast(state, order.who) ? 5 : 2 * short[order.who] }));
  for (const { n, can } of all.sort((a, b) => b.need - a.need)) if (can || last) apply(state, { type: 'fillShip', order: n });
}
function inPatches(state: GameState, careful: boolean): void {
  const [anvil] = state.rocks, { patches } = state, docked = hauler(state).docked, store = storeSize(anvil);
  // The careless one gives both whatever there is, the moment they land.
  if (docked) { if (careful) fillShips(state); else patches.orders.forEach((_, n) => apply(state, { type: 'fillShip', order: n })); }
  if (!careful && state.tick % (3 * DAY) !== 0) return;
  // Odo takes what nobody has ordered, when the store is full of it.
  const wanted = (ore: Ore): number => patches.orders.reduce((sum, order) => sum + (order.ore === ore ? wantsMore(order) : 0), 0) + (careful && ore === 'verdite' && patches.visit % SUPPER !== 0 ? 1.4 * patches.visit + 0.24 * patches.visit * patches.visit : 0);
  // Buys what will not be dug in time, when that fills somebody up.
  if (careful) for (const order of patches.orders) { const short = wantsMore(order) - anvil.stores[order.ore]; if (docked && short > 0 && short <= state.quick.stock && state.credits > askedFor(state, order.ore, short) + 60 && canBuy(state, anvil, order.ore, short)) apply(state, { type: 'buy', rock: 0, ore: order.ore, crates: short }); }
  if (stored(anvil) >= store * 0.85) {
    const [most] = [...ORES].sort((a, b) => anvil.stores[b] - wanted(b) - anvil.stores[a] + wanted(a));
    if (most !== undefined) { const spare = anvil.stores[most] - wanted(most); if (spare > 3) apply(state, { type: 'load', rock: 0, ore: most, crates: Math.ceil(careful ? spare / 3 : spare) }); }
  }
  for (const b of anvil.buildings) if (b.kind === 'mine' && finished(b) && oreUnder(anvil, b.cell) === null && !patches.dry.some(({ cell }) => careful && cell === b.cell)) apply(state, { type: 'scrap', rock: 0, cell: b.cell });
  if (!careful) { if (!build(state, 'mine', 0)) build(state, 'habitat', 0); return; }
  mend(state);
  const plan = supply(state, anvil, true), keep = 80;
  if (Math.min(plan.air, plan.water) < anvil.people) { grow(state, 0); return; }
  if (state.raid.coming.length > 0 && have(state, 'popgun') < Math.min(6, 1 + patches.visit / 3)) { build(state, 'popgun', keep); return; }
  const fewest = [...ORES].filter((ore) => EVERY.some((c) => fits(state, anvil, 'mine', c) && oreUnder(anvil, c) === ore)).sort((a, b) => minesOn(state, a) - minesOn(state, b) || anvil.stores[a] - anvil.stores[b])[0];
  const workers = anvil.people - plan.workersUsed;
  if (fewest !== undefined && have(state, 'mine') < 9 && workers >= BUILDINGS.mine.workers) { build(state, 'mine', keep, fewest); return; }
  if (store < 14 + patches.visit * 9) { build(state, 'vault', keep); return; }
  if (have(state, 'refinery') < Math.min(3, patches.visit / 3) && workers > 0) { build(state, 'refinery', keep); return; }
  const shallow = anvil.buildings.find((b) => canDeepen(state, anvil, b) && b.on);
  if (shallow !== undefined && patches.visit > 4 && state.credits > drillCost(state) + 300) { apply(state, { type: 'drill', rock: 0, cell: shallow.cell }); return; }
  if (roomIn(plan) < anvil.people + 6) grow(state, keep + 60);
}

/** What it can do without, the first first. What keeps the others breathing is not on it. */
const SHUTS: readonly Kind[] = ['refinery', 'canteen', 'mine', 'popgun', 'turret'];
/**
 * Three ways of taking care: pay them for as long as there is money, close whatever they are tired of, or whichever of the
 * two is cheaper this time. The other three look for a way never to lose. One closes every time, and puts up a pop gun where
 * that stood. The second closes everything first, behind shields, and saves all its money for the last few people. The last
 * never pays anybody: it closes every time, and frees whoever it takes to go to every light.
 */
export type Way = 'pays' | 'shuts' | 'both' | 'guns' | 'late' | 'light';
const FEW = 5;
/** Some shut even what is still at work, so that enough people are free to go to the light, and opens it again after. */
function freeForLight(state: GameState): void {
  const [anvil] = state.rocks, { light } = state.owned;
  if (light === null || light.back !== null) { for (const b of anvil.buildings) if (b.shut === true && !isClosed(state, b)) apply(state, { type: 'shut', rock: 0, cell: b.cell }); return; }
  if (anvil.people < light.needs) return;
  for (const b of anvil.buildings) if (idleOn(state) < light.needs && b.shut !== true && BUILDINGS[b.kind].workers > 0) apply(state, { type: 'shut', rock: 0, cell: b.cell });
}
function inOwned(state: GameState, careful: boolean, way: Way): void {
  const [anvil] = state.rocks, clock = hauler(state), store = storeSize(anvil), { owned } = state;
  if (clock.docked) for (const ore of ORES) apply(state, { type: 'load', rock: 0, ore, crates: 99 });
  if (!careful) { if (state.tick % (3 * DAY) === 0 && !build(state, 'mine', 0)) build(state, 'vault', 0); return; }
  mend(state);
  if (way === 'guns' || way === 'light') {
    if (way === 'light') { freeForLight(state); apply(state, { type: 'sendOut' }); }
    if (clock.docked) apply(state, { type: 'closeDown' });
    const closed = anvil.buildings.find((b) => isClosed(state, b));
    if (closed !== undefined) apply(state, { type: 'scrap', rock: 0, cell: closed.cell });
    if (anvil.buildings.filter((b) => isTurret(b) && b.shut !== true).length < Math.max(1, anvil.people)) build(state, 'popgun', 0);
    return;
  }
  if (way === 'late') freeForLight(state);
  // Whoever has no work can go and look.
  if (owned.light !== null && owned.light.back === null) {
    if (idleOn(state) >= owned.light.needs) apply(state, { type: 'sendOut' });
  }
  const crew = crewOf(state), cost = stayCost(state), pays = state.credits >= cost + 60;
  if (clock.docked && staysFor(state) <= DAY && owned.answer === null) {
    const guns = anvil.buildings.filter((b) => isTurret(b) && b.on).length, dear = crew !== undefined && isTurret(crew) && guns <= 1 + owned.seen / 4;
    // Together: money while it is cheap for how many it keeps, and never the last guns.
    const pay = way === 'pays' || (way === 'late' && (anvil.people <= FEW || dear || crew === undefined)) || (way === 'both' && (dear || cost < 0.55 * state.credits));
    if (pay && pays) apply(state, { type: 'keepPeople' });
    else if (way !== 'pays' && !dear && goAnyway(wantOut(state)) < wantOut(state)) apply(state, { type: 'closeDown' });
  }
  const plan = supply(state, anvil, true);
  // Guns first: whoever is short of workers shuts what matters least.
  if (plan.workersUsed > anvil.people) { for (const kind of SHUTS) { const b = anvil.buildings.find((one) => one.kind === kind && one.shut !== true && finished(one)); if (b !== undefined) { apply(state, { type: 'shut', rock: 0, cell: b.cell }); return; } } }
  const guns = anvil.buildings.filter((b) => isTurret(b) && b.shut !== true).length, wantGuns = Math.min(8, 1 + owned.seen / 2), keep = way === 'shuts' || way === 'late' ? 100 : cost * 0.6;
  if (way === 'late' && owned.seen > 3 && have(state, 'shield') < 2 && state.credits > 2000 && build(state, 'shield', 1000)) return;
  // Money is no use to whoever shuts things: it buys work for those who stay, and room for it.
  if ((way === 'shuts' || way === 'late') && anvil.buildings.filter((b) => BUILDINGS[b.kind].workers > 0 && b.on).length < 5) {
    if (build(state, 'mine', 100) || build(state, 'turret', 100)) return;
    const closed = anvil.buildings.find((b) => isClosed(state, b));
    if (closed !== undefined) apply(state, { type: 'scrap', rock: 0, cell: closed.cell });
    return;
  }
  if (guns < wantGuns) { build(state, 'turret', state.raid.coming.length > 0 ? 100 : keep); return; }
  if (anvil.buildings.filter((b) => b.kind === 'mine' && b.shut !== true).length < 7 && owned.seen < 14) { build(state, 'mine', keep); return; }
  if (store < 40 + 2 * owned.seen) { build(state, 'vault', keep); return; }
  if (have(state, 'refinery') < 2) build(state, 'refinery', keep);
}

export interface Outcome { readonly state: GameState; /** Of play at the usual pace. */ readonly minutes: number; readonly hits: number; readonly over: 'alone' | 'empty' | 'command' | 'endless' }
export function playScenario(scenario: Scenario, seed: number, careful: boolean, look?: (state: GameState) => void, days = 700, way: Way = 'both'): Outcome {
  const state = newGame('2', seed, scenarioSetup(scenario), 'quick'), [anvil] = state.rocks;
  let hits = 0;
  // The call is only words.
  apply(state, { type: 'answered' });
  while (state.result === null && dayOf(state) < days) {
    for (const { type } of step(state)) if (type === 'hit' || type === 'destroyed') hits += 1;
    look?.(state);
    if (state.tick % 20 === 0) { if (scenario === 'patches') inPatches(state, careful); else inOwned(state, careful, way); }
  }
  const over = state.result === null ? 'endless' : !anvil.buildings.some(({ kind }) => kind === 'command') ? 'command' : anvil.people <= 0 ? 'empty' : 'alone';
  return { state, minutes: state.tick / TICKS_PER_SECOND / 60, hits, over };
}
