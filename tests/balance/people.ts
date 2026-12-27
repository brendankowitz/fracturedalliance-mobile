/** Players who fill orders and answer calls as the app puts them, for contracts 3b and 4. */
import { homes, scoutTrip, settleTrip } from '@game/belt';
import { CELLS } from '@game/board';
import { affords, canBuild, doubledMines, oreUnder, stored, storeSize } from '@game/colony';
import { DAY, ORE, ORES, type Kind, type Ore } from '@game/content';
import type { Order } from '@game/orders';
import { GIFT, ifMet, RIVALS } from '@game/relations';
import { apply } from '@game/step';
import { dayOf, type GameState } from '@game/state';
import { buyer, hauler } from '@game/trade';
import { PEOPLE } from '../../src/story/people';
import { waitingCall } from '../../src/app/story/people';
import type { Reply } from '../../src/app/story';
import { sellAll, type Manner } from './player';

const canGive = (state: GameState, reply: Reply): boolean => (reply.cost ?? []).every((effect) => affords(state, state.rocks[0], effect));
/** Whoever has nothing left to build with borrows once, early enough for it to matter. */
function borrow(state: GameState): void { if (dayOf(state) < 40) apply(state, { type: 'loan' }); }
function give(state: GameState, reply: Reply): void {
  for (const effect of reply.cost ?? []) apply(state, { type: 'effect', rock: 0, effect });
  for (const command of reply.then) apply(state, command);
}
/** Opens every call. Of the demands, those with these numbers are met, or refused on their last day when they cannot be. */
export function answerCalls(state: GameState, meets: readonly number[], careful = false): void {
  for (const who of RIVALS) {
    const call = waitingCall(state, who), { due, made } = state.relations.demands, meet = meets.includes(made) && !(careful && ifMet(state) === 'raid');
    if (call === null) continue;
    const [first, second] = call.replies;
    if (call.until === undefined || second === undefined) { if (first !== undefined) give(state, first); continue; }
    if (first !== undefined && meet && canGive(state, first)) give(state, first);
    else if (!meet || (due !== null && due - state.tick < DAY)) give(state, second);
  }
}

/** With no trust left Vex comes again and again, so a sensible player saves up the gift that Vex likes. Somebody `early` sends it at once, to be nearer a truce. Returns that ore, which is not to be sold. The harbour is no different. */
export function makeUp(state: GameState, early = false, who: 'kryll' | 'hollum' = 'kryll'): Ore | null {
  const { trust, gifted } = state.relations, ore = GIFT.likes[who];
  if ((trust[who] > 0 && !early) || gifted.includes(who)) return null;
  apply(state, { type: 'present', who, ore });
  return ore;
}

/** The orders worth filling: the most urgent that can still be, and no more than are needed. The others are let down. */
const byDue = ({ orders, tick, rocks: [{ stores }] }: GameState): Order[] => orders.open.filter((o) => o.crates - o.sent <= ((o.due - tick) / DAY) * 3 + stores[o.ore])
  .sort((a, b) => a.due - b.due).slice(0, Math.max(1, NEEDED - orders.filled));
/** Crates of an ore a day. */
const dug = ({ rocks: [anvil] }: GameState, ore: Ore): number => {
  const doubled = doubledMines(anvil);
  return anvil.buildings.reduce((sum, b) => sum + (b.kind === 'mine' && b.on && oreUnder(anvil, b.cell) === ore ? (doubled.has(b.id) ? 2 : 1) : 0), 0);
};
const SLACK = 0.7, NEEDED = 3;
/** Sees to the most urgent order that can still be filled, then to the others, and sells the rest. */
export const FILLER: Manner = {
  sensible: true,
  // Two mines for the order that comes first, and then for the next.
  want(state) {
    return byDue(state).find(({ ore }) => state.rocks[0].buildings.filter(({ kind, cell }) => kind === 'mine' && oreUnder(state.rocks[0], cell) === ore).length < 2)?.ore;
  },
  manage(state) {
    answerCalls(state, []);
    borrow(state);
    const saved = makeUp(state);
    // While there is time, what sells for building comes first, and then the order.
    const served = byDue(state).filter((order) => {
      const days = (order.due - state.tick) / DAY, needs = order.crates - order.sent;
      return state.credits > 300 || needs > SLACK * days * dug(state, order.ore);
    });
    for (const { id } of served) apply(state, { type: 'deliver', rock: 0, order: id, crates: 5 });
    if (!hauler(state).docked) return;
    for (const ore of ORES) if (!served.some((order) => order.ore === ore) && ore !== saved) apply(state, { type: 'load', rock: 0, ore, crates: 5 });
  },
};
/** Sends a crate to everybody in turn, and so fills nobody's. */
export const PLEASER: Manner = {
  manage(state) {
    for (const { id } of [...state.orders.open]) apply(state, { type: 'deliver', rock: 0, order: id, crates: 1 });
    sellAll(state);
  },
};
/** Looks after a second rock, lent or settled: mines for the four who live there, repairs, and a freighter that stays at home while it is hunted. */
export function tendSecond(state: GameState): void {
  const [, second] = homes(state), { ambush, routes } = state.belt;
  if (second === undefined) return;
  const { rock } = second, mines = second.buildings.filter(({ kind }) => kind === 'mine').length;
  for (const b of second.buildings) if (b.hurt) apply(state, { type: 'repair', rock, cell: b.cell });
  if (routes.length === 0) apply(state, { type: 'freight', rock, to: 0, cargo: 'ore' });
  for (const route of routes) if (route.held !== (ambush?.route === route.id)) apply(state, { type: 'hold', route: route.id });
  if (mines >= Math.floor(second.people / 2)) return;
  const price = (cell: number): number => { const ore = oreUnder(second, cell); return ore === null ? 0 : ORE[ore].price; };
  const [cell] = Array.from({ length: CELLS }, (_, n) => n).filter((n) => canBuild(state, second, 'mine', n)).sort((a, b) => price(b) - price(a));
  if (cell !== undefined) apply(state, { type: 'build', rock, kind: 'mine', cell });
}
/** Sends Late Fee out until a free rock is known, and settles the nearest once there is money for it. */
export function settleOne(state: GameState): void {
  const [dark] = state.belt.map.filter(({ seen, id }) => !seen && scoutTrip(state, 0, id).trouble === null);
  if (dark !== undefined && !state.belt.map.some(({ seen, owner, look }) => seen && owner === null && look !== 'map-wreck')) apply(state, { type: 'scout', rock: 0, to: dark.id });
  const [free] = state.belt.map.filter(({ id, seen, owner }) => seen && owner === null && settleTrip(state, 0, id).trouble === null).sort((a, b) => settleTrip(state, 0, a.id).days - settleTrip(state, 0, b.id).days);
  if (homes(state).length < 2 && free !== undefined) apply(state, { type: 'settle', rock: 0, to: free.id });
}

/** What each demand asks for, in credits and in greyline. */
const asks = (made: number, what: 'credits' | 'greyline'): number => (PEOPLE.kryll.demands[made - 1]?.meet.effects ?? [])
  .reduce((sum, effect) => sum + (what === 'credits' ? ('credits' in effect ? -effect.credits : 0) : 'crates' in effect ? -effect.crates.n : 0), 0);
/**
 * Contract 4: ships what it can, and meets the demands with these numbers, first to seventh, when it can afford them.
 * With `truce` it signs one whenever Vex will, and a deal with it. Whoever means to give greyline digs it in time.
 */
export const talker = (meets: readonly number[], truce: boolean, careful = false, early = false): Manner => ({
  sensible: true,
  want(state) {
    const [anvil] = state.rocks, mines = anvil.buildings.filter(({ kind }) => kind === 'mine');
    return (early || meets.some((n) => asks(n, 'greyline') > 0)) && mines.length >= (early || (meets.length > 5 && !careful) ? 1 : 2) && !mines.some(({ cell }) => oreUnder(anvil, cell) === 'greyline') ? 'greyline' : undefined;
  },
  keeps({ relations: { demands } }) { return demands.due !== null && meets.includes(demands.made) ? asks(demands.made, 'credits') : 0; },
  manage(state) {
    const { demands } = state.relations;
    answerCalls(state, meets, careful);
    const saved = makeUp(state, early);
    if (truce) { apply(state, { type: 'truce', who: 'kryll' }); apply(state, { type: 'deal', who: 'kryll' }); }
    for (const { id } of [...state.orders.open]) apply(state, { type: 'deliver', rock: 0, order: id, crates: 5 });
    const [anvil] = state.rocks, to = buyer(state, anvil);
    // Odo pays less, so only what there is no more room for goes there.
    if (to === null || (to === 'odo' && stored(anvil) < storeSize(anvil))) return;
    const next = demands.due === null ? demands.made + 1 : demands.made, spare = state.rocks[0].stores.greyline - (meets.includes(next) ? asks(next, 'greyline') : 0);
    for (const ore of ORES) if (ore !== saved && (ore !== 'greyline' || spare > 0)) apply(state, { type: 'load', rock: 0, ore, crates: ore === 'greyline' ? Math.min(5, spare) : 5 });
  },
});
/** Never opens Comms. */
export const SILENT: Manner = { sensible: true, manage: sellAll };
/** The greyline and the 350 credits are what hurts, so this one meets the rest. */
export const MIX = [1, 3, 5] as const, EVERY = [1, 2, 3, 4, 5, 6, 7] as const;
const LATER: readonly Kind[] = ['mine', 'mine', 'refinery', 'vault', 'mine', 'mine', 'refinery', 'mine', 'solar', 'mine', 'refinery', 'habitat', 'mine', 'mine', 'refinery', 'vault', 'mine', 'mine', 'refinery'];
/** For whoever is `sensible`, and so adds power, people, air and water as they go. */
export const NO_TURRETS: readonly Kind[] = ['mine', 'mine', 'solar', 'habitat', 'mine', 'refinery', 'mine', 'solar', 'mine', 'refinery', 'habitat', ...LATER];
export const SOME_TURRETS: readonly Kind[] = ['mine', 'mine', 'solar', 'habitat', 'mine', 'refinery', 'turret', 'mine', 'solar', 'mine', 'refinery', 'habitat', 'turret', ...LATER];
export const GOOD_TURRETS: readonly Kind[] = ['mine', 'mine', 'solar', 'habitat', 'turret', 'mine', 'refinery', 'turret', 'mine', 'solar', 'mine', 'refinery', 'habitat', 'turret', 'shield', 'mine', 'mine', 'refinery', 'vault', 'mine', 'mine', 'refinery', 'turret', ...LATER];
/** The same, with a refinery before the people: what pays when repairs are dear or nobody pays rent. */
export const REFINERY_FIRST: readonly Kind[] = [
  'mine', 'mine', 'solar', 'refinery', 'habitat', 'turret', 'mine', 'turret', 'mine', 'mine', 'solar', 'refinery', 'habitat', ...GOOD_TURRETS.slice(12),
];
