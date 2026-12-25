/** The four roads through contract 6, each with somebody who knows what they are doing and somebody who does not. */
import { grounded, loadCost, loadedNow, siloRoom, WARHEADS } from '@game/barrage';
import { homeOf } from '@game/relations';
import { ENGINE_CELLS, ground } from '@game/board';
import { ORES, type Kind, type Ore } from '@game/content';
import { craftAt, isReady, mendCost, MOST_SHIPS, sailors, shipCost, stuck } from '@game/fleet';
import { burnsADay, flightPlan } from '@game/move';
import { newGame } from '@game/newGame';
import { forecast, runLacks } from '@game/ram';
import { GIFT, canSign } from '@game/relations';
import { refusedBy, type Loan, type Party } from '@game/sides';
import { dayOf, type Colony, type GameState } from '@game/state';
import { apply } from '@game/step';
import { hauler } from '@game/trade';
import type { TurretKind } from '@game/turrets';
import { COLONY, mason, type Order } from './captain';
import { answerCalls } from './people';
import { play, type Played } from './player';
import { CARELESS, STEADY, type Pilot } from './rammer';

export const ROADS = ['ram', 'fleet', 'barrage', 'peace'] as const;
export type Road = (typeof ROADS)[number];
export type Hand = 'steady' | 'careless';

/** The contract as the calls leave it on its first day. */
export function crossfire(seed: number, ally: Party | 'nobody', loan: Loan, trust = 2): GameState {
  const state = newGame('6', seed);
  Object.assign(state.relations.trust, { hollum: trust, grund: trust });
  state.sides.loan = loan;
  if (ally !== 'nobody') apply(state, { type: 'effect', rock: 0, effect: { trust: { who: ally === 'grund' ? 'hollum' : 'grund', n: -1 } } });
  apply(state, { type: 'side', ally });
  return state;
}
const foe = (state: GameState): Colony | undefined => { const who = refusedBy(state); return who === null ? undefined : homeOf(state, who); };

type Player = (state: GameState) => void;
/** Flies beside them, and into them, again and again. */
function rammer(hand: Hand, wants: number): Player {
  const pilot: Pilot = hand === 'steady' ? STEADY : CARELESS;
  return (state) => {
    const { run } = state.burn, target = foe(state);
    if (run !== null) {
      if (run.phase === 'crash') { apply(state, { type: 'hurry' }); apply(state, { type: 'home' }); return; }
      if (run.phase !== 'flying' || run.age % 9 !== 0) return;
      const { across, overburn } = pilot(state, run);
      apply(state, { type: 'steer', across });
      if (run.overburn !== overburn) apply(state, { type: 'overburn', on: overburn });
      return;
    }
    const [anvil] = state.rocks, engines = anvil.buildings.filter(({ kind, on }) => kind === 'engine' && on).length;
    if (target === undefined || engines < wants || state.burn.flight !== null) return;
    if (hand === 'steady' && (forecast(state, target).breaks === 'no' || anvil.buildings.some(({ hurt }) => hurt))) return;
    if (runLacks(state, target.rock) === null) { apply(state, { type: 'ram', rock: target.rock }); return; }
    const plan = flightPlan(state, { x: 0, y: 0 }, target.rock);
    // A long way is flown in two or three goes, with time to dig between them.
    if (plan.trouble === null && anvil.stores.ember >= Math.min(18, plan.ember + burnsADay(state))) apply(state, { type: 'fly', x: 0, y: 0, beside: target.rock });
  };
}
/** Builds ships, waits until there are enough, and sends them. */
function captain(order: Order, enough: number, after: number): Player {
  return (state) => {
    const [anvil] = state.rocks, target = foe(state), here = craftAt(state, 0).filter((craft) => isReady(state, craft));
    if (anvil.buildings.length >= after && state.fleet.ships.length < MOST_SHIPS && state.credits >= shipCost(...order) + 40) apply(state, { type: 'buildShip', rock: 0, hull: order[0], parts: order[1] });
    for (const craft of here) if (craft.whole < 0.8 && state.credits >= mendCost(craft)) apply(state, { type: 'mendShip', ship: craft.id });
    if (target === undefined) return;
    for (const colony of state.rocks) if (colony.owner !== 'us' && colony.ships.some((ship) => ship.side === 'us' && ship.racks > 0)) apply(state, { type: 'fireRacks', rock: colony.rock });
    if (here.filter((craft) => craft.whole > 0.75).length >= enough && sailors(state, 0).length >= enough && stuck(state, 0, target.rock) === null) apply(state, { type: 'sendFleet', from: 0, to: target.rock });
  };
}
/** Fills the silos and fires. The careful one aims everything at their command, and the other draws a line right across. */
function gunner(hand: Hand, room: number): Player {
  return (state) => {
    const target = foe(state), loaded = loadedNow(state), all = siloRoom(state);
    if (target === undefined || all === 0) return;
    const mix = hand === 'steady' ? (['blast', 'blast', 'decoy'] as const) : (['scatter', 'blast'] as const), add = mix[loaded % mix.length] ?? 'blast';
    if (loaded < all) { if (state.credits >= loadCost([add]) + 100) apply(state, { type: 'loadSilo', add: [add] }); if (loaded + 1 < all) return; }
    if (all < room || grounded(state, target.rock) !== null || state.barrage.salvos.some(({ side }) => side === 'us')) return;
    const command = target.buildings.find(({ kind }) => kind === 'command')?.cell ?? 0, [from, to] = hand === 'steady' ? [command, command] : [0, 35];
    apply(state, { type: 'barrage', rock: target.rock, from: ground(from), to: ground(to), use: WARHEADS });
  };
}
/** Both hold against us what the other gets. So the careful one wins over one of them with a gift, signs, and leaves the other to the supper. The careless one gives everybody everything and looks at Comms now and then, and half of them promise more than they have. */
function diplomat(hand: Hand): Player {
  return (state) => {
    const day = dayOf(state), { trust } = state.relations;
    if (hand === 'careless' && day % 9 !== 0) return;
    answerCalls(state, []);
    for (const who of ['hollum', 'grund'] as const) {
      if (hand === 'careless' || (trust[who] < 3 && (who === 'hollum' || trust.hollum > 4))) apply(state, { type: 'present', who, ore: GIFT.likes[who] });
      if (canSign(state, who)) apply(state, { type: 'truce', who });
      if (hand === 'careless' && state.seed % 2 === 1) apply(state, { type: 'deal', who });
    }
    if (dayOf(state) >= 50 && state.credits >= 120 && !SUPPER.has(state)) {
      SUPPER.add(state);
      apply(state, { type: 'effect', rock: 0, effect: { credits: -120 } });
      for (const who of ['hollum', 'grund'] as const) apply(state, { type: 'effect', rock: 0, effect: { trust: { who, n: 1 } } });
    }
  };
}
const SUPPER = new WeakSet<GameState>();

const RACKED: Order = ['fighter', ['gun', 'rack']];
const MORE: readonly Kind[] = ['turret', 'habitat', 'solar', 'mine', 'solar', 'refinery', 'mine', 'solar', 'vault', 'shield', 'mine'];
const LISTS: Readonly<Record<Road, readonly Kind[]>> = {
  ram: [...COLONY, 'engine', 'engine', ...MORE], fleet: [...COLONY, ...MORE],
  barrage: ['mine', 'mine', 'solar', 'silo', ...COLONY.slice(3), 'silo', 'solar', ...MORE], peace: [...COLONY, ...MORE],
};
/** Two careless rammers in three go as soon as they have two engines, which a careless pilot burns out. Careless captains go with four ships. */
export function travel(road: Road, hand: Hand, seed: number, loan: Loan = road === 'barrage' ? 'missiles' : 'ships', ally: Party | 'nobody' = road === 'peace' ? 'nobody' : seed % 2 === 0 ? 'grund' : 'hollum', watch: Player = () => undefined, plans: readonly TurretKind[] = []): Played {
  const state = crossfire(seed, ally, loan), rebuild = mason(), steady = hand === 'steady';
  state.plans.owned = plans;
  const does = { ram: () => rammer(hand, steady || seed % 3 > 0 ? 2 : 3), fleet: () => captain(RACKED, steady ? 6 : 4, steady ? 9 : 5), barrage: () => gunner(hand, steady ? 12 : 6), peace: () => diplomat(hand) }[road]();
  const keep: Partial<Record<Ore, number>> = road === 'ram' ? { ember: 26 } : road === 'peace' ? { ember: 12, verdite: 12 } : {};
  const list: readonly Kind[] = steady ? LISTS[road] : road === 'ram' ? [...COLONY, 'habitat', 'solar', 'engine', 'engine', 'engine', ...MORE.slice(3)] : LISTS[road].filter((kind, n, all) => kind !== 'shield' && (kind !== 'turret' || all.indexOf(kind) === n));
  return play(state, list, steady ? 0.5 : 2, steady, Infinity, {
    adapts: true, sensible: true, spare: road === 'ram' ? ENGINE_CELLS : [],
    // First a colony that earns, then what the road asks for.
    want: (now) => (now.rocks[0].buildings.length < (steady ? 10 : 4) ? undefined : ORES.find((ore) => (keep[ore] ?? 0) > now.rocks[0].stores[ore])),
    // Once the colony earns, ships come before more of the colony.
    keeps: (now) => (steady && road === 'fleet' && now.rocks[0].buildings.length > 9 && now.fleet.ships.length < 6 ? 860 : 0),
    manage(now) {
      watch(now);
      does(now);
      if (now.burn.run !== null) return;
      if (steady || dayOf(now) % 9 === 0) rebuild(now);
      if (hauler(now).docked) for (const ore of ORES) apply(now, { type: 'load', rock: 0, ore, crates: Math.max(0, Math.min(5, now.rocks[0].stores[ore] - (keep[ore] ?? 0))) });
    },
  });
}
