/** What a contract asks for, in words, and how far along it is. */
import type { Goal } from './contracts';
import { greatShield, loadedNow, OUR_DAYS, siloRoom } from './barrage';
import { daysTo, homes, SCOUT, ticksTo } from './belt';
import { atCourt, BROADCAST_DAYS, broadcastDay, courtRock, endingDone, NEAR } from './court';
import { BUILD_TICKS, DAY, ORE, type Kind } from './content';
import { fleetDays } from './fleet';
import { fastest } from './move';
import { harbourRock, isAtHarbour, STREETS, type Street } from './harbour';
import { isPart } from './pieces';
import { RUN_UP } from './ram';
import { homeOf, MOST_TRUST, TRUCE, truceLeft } from './relations';
import { losers, refusedBy } from './sides';
import { courtGoal } from './storm';
import { colonyAt, contractOf, dayOf, deadlineOf, finished, type GameState, type Side } from './state';

/** As an instruction, to be followed by "by day 100". */
export function goalLine(goal: Goal): string {
  switch (goal.kind) {
    case 'ship': return `Ship ${goal.crates} crates`;
    case 'shipOre': return `Ship ${goal.crates} crates of ${ORE[goal.ore].name.toLowerCase()}`;
    case 'orders': return `Fill ${goal.orders} special orders`;
    case 'survive': return Number.isFinite(goal.days) ? `Last ${goal.days} days` : 'Last as long as you can';
    case 'haulers': return 'Fill every hauler';
    case 'destroyShip': return `Destroy the ${goal.ship}`;
    case 'barrage': return `Flatten ${goal.buildings} buildings in one barrage`;
    case 'breakOrPeace': return `Break one side, or reach trust ${goal.trust} with both`;
    case 'reach': return `Reach the ${goal.place}`;
    case 'join': return 'Bring the Elder’s rock to ours';
    case 'harbour': return 'Reach the harbour';
  }
}

export interface Progress { readonly done: number; readonly of: number; readonly text: string }
/** The goal is met when `done` reaches `of`. */
export const goalOf = (state: GameState): Progress => courtGoal(state) ?? firstGoal(state);
/** What the contract itself asks for. Where the court comes after it, that is not all. */
export function firstGoal(state: GameState): Progress {
  const { goal } = contractOf(state), { relations } = state;
  switch (goal.kind) {
    case 'ship': return { done: state.shipped, of: goal.crates, text: `Shipped ${state.shipped} of ${goal.crates} crates` };
    case 'shipOre': {
      const done = state.shippedOf[goal.ore];
      return { done, of: goal.crates, text: `Shipped ${done} of ${goal.crates} ${ORE[goal.ore].name.toLowerCase()}` };
    }
    case 'orders': return { done: state.orders.filled, of: goal.orders, text: `Filled ${state.orders.filled} of ${goal.orders} orders` };
    case 'survive': return { done: dayOf(state) - 1, of: goal.days, text: `Lasted ${dayOf(state) - 1} days` };
    case 'haulers': return { done: state.quick.filled, of: Infinity, text: `Filled ${state.quick.filled} ${state.quick.filled === 1 ? 'hauler' : 'haulers'}` };
    case 'destroyShip': {
      const done = state.fleet.sunk.includes(goal.ship) ? 1 : 0;
      return { done, of: 1, text: done === 1 ? `The ${goal.ship} is gone` : goalLine(goal) };
    }
    case 'barrage': return { done: state.barrage.best, of: goal.buildings, text: `Best barrage: ${state.barrage.best} of ${goal.buildings} buildings` };
    case 'breakOrPeace': {
      const sides = ['hollum', 'grund'] as const, least = Math.min(...sides.map((who) => relations.trust[who]));
      const broken = losers(state).filter((who) => relations.broken.includes(who)), harbour = state.tale === null ? 'Odo' : 'Wren';
      if (broken.length > 0) return { done: goal.trust, of: goal.trust, text: broken.length > 1 ? 'Both commands are broken' : `${broken[0] === 'hollum' ? harbour : 'The Elder'}’s command is broken` };
      const against = refusedBy(state), whose = against === 'grund' ? 'The Elder’s' : `${harbour}’s`;
      if (against === null || least >= goal.trust) return { done: least, of: goal.trust, text: `Trust with both: ${least} of ${goal.trust}` };
      const left = state.sides.walls[against], walls = contractOf(state).sides?.walls[against] ?? 0;
      return { done: walls - left, of: walls + 1, text: left === walls ? `${whose} command still stands` : left === 0 ? `${whose} command has no walls left` : `${whose} command: ${left} of ${walls} walls left` };
    }
    case 'join': {
      const { joins } = contractOf(state), won = joins !== undefined && isPart(state, joins.who);
      if (joins === undefined || won) return { done: 1, of: 1, text: 'The Elder’s rock is one with ours' };
      return { done: 0, of: 1, text: `Trust ${Math.min(relations.trust[joins.who], joins.trust)} of ${joins.trust}, raids held off ${Math.min(state.joining.held, joins.held)} of ${joins.held}` };
    }
    case 'harbour': {
      const { phase, streets } = state.harbour, are = (now: Street): number => streets.filter((street) => street === now).length;
      return { done: Number(phase === 'over'), of: 1, text: { away: goalLine(goal), gate: 'At the harbour gate', line: `${are('open')} of ${STREETS} streets have opened`, push: `${are('dark')} of ${STREETS} streets are empty`, over: 'It is over' }[phase] };
    }
    case 'reach': {
      const { phase } = state.court, done = endingDone(state);
      if (phase === 'tell' && done < 1) return { done: broadcastDay(state) - 1, of: BROADCAST_DAYS, text: `On the air, day ${broadcastDay(state)} of ${BROADCAST_DAYS}` };
      return { done, of: 1, text: { way: atCourt(state) ? 'At Tribunal. First the raid has to go' : goalLine(goal), guard: 'Get past the guard', door: 'At the courthouse', ram: 'Fly Anvil into Tribunal', tell: 'The whole night is out', sell: 'Bring it to Helion’s ship' }[phase] };
    }
  }
}

/** With so many days left, whatever is still missing can be there: a silo to build, and missiles from it. */
const enough = (): number => BUILD_TICKS / DAY + OUR_DAYS;
/** The rock itself can need longer than that to cross the whole map. */
const FAR_DAYS = 25;
/** The most trust that truces can still bring with each of them, before the end. */
function trustToCome(state: GameState, who: 'hollum' | 'grund', days: number): number {
  const left = truceLeft(state, who), held = left === null ? 0 : TRUCE.days - left / DAY;
  return Math.floor((held + days) / TRUCE.earns) - Math.floor(held / TRUCE.earns);
}
/** How many finds could still be settled before the end: the open one, those on their way, and whatever a scout can reach by then. */
function findsToCome(state: GameState, days: number): number {
  const { finds: { open, coming }, belt: { map, journeys }, tick } = state, end = tick + days * DAY;
  const inTime = (rock: number): boolean => journeys.some(({ kind, side, to, due }) => kind === 'scout' && side === 'us' && to === rock && due <= end) || homes(state).some((home) => ticksTo(state, home.rock, rock, SCOUT.speed) <= days * DAY);
  return (open === null ? 0 : 1) + coming.filter(({ due }) => due <= end).length + map.filter(({ id, find }) => find && inTime(id)).length;
}
/** Whether anything of ours could still be over their command in time. It asks only about time: whatever is in the way today, such as the hauler, or money, may not be tomorrow. */
function canStrike(state: GameState, rock: number, days: number): boolean {
  const here = colonyAt(state, rock), ours = ({ side }: { readonly side: Side }): boolean => side === 'us', stands = (kind: Kind): boolean => homes(state).some(({ buildings }) => buildings.some((b) => b.kind === kind));
  if (here?.ships.some(ours) === true || here?.missiles.some(ours) === true) return true;
  if (state.belt.journeys.some((trip) => ours(trip) && trip.to === rock && (trip.kind === 'missiles' || trip.kind === 'fleet'))) return true;
  if (days >= OUR_DAYS && (loadedNow(state) > 0 || stands('silo'))) return true;
  if (state.fleet.ships.some((craft) => Math.max(0, craft.ready - state.tick) / DAY + fleetDays(state, craft.at ?? 0, rock, [craft]) <= days)) return true;
  return state.burn.run !== null || (stands('engine') ? 0 : BUILD_TICKS / DAY) + Math.max(0, daysTo(state, 0, rock, 1) - RUN_UP) / fastest(state) <= days;
}
/** Whether no barrage of ours can be over the Annex in time: it needs the days to land, and a silo more when all we have would burst on the great shield. */
function tooLateToFire(state: GameState, days: number): string | null {
  const { annex, salvos } = state.barrage;
  if (annex === null || salvos.some(({ side }) => side === 'us')) return null;
  if (days < OUR_DAYS) return 'Missiles take nearly 2 days to land, and there is less than that left.';
  const building = homes(state).some(({ buildings }) => buildings.some((b) => b.kind === 'silo' && !finished(b)));
  return building || siloRoom(state) > greatShield(state, annex) ? null : `A silo, and missiles from it, cannot be there in the ${Math.ceil(days)} days left.`;
}
/** Days until an engine could run: none when one stands, whatever ails it, and no more than it takes to build one. */
const engineIn = ({ rocks: [anvil] }: GameState): number => Math.min(BUILD_TICKS, ...anvil.buildings.flatMap(({ kind, built }) => (kind === 'engine' ? [Math.max(0, BUILD_TICKS - built)] : []))) / DAY;
/** Whether the courthouse, or the harbour, is further than three engines could take us, once the first of them can run. On slow orbits it may be coming nearer by itself, so nothing is said there. */
function tooFar(state: GameState, days: number): string | null {
  const court = contractOf(state).harbour === undefined ? courtRock(state) : harbourRock(state);
  if (state.court.phase !== 'way' || isAtHarbour(state) || court === undefined || state.belt.shape === 'orbit') return null;
  const need = (daysTo(state, 0, court.id, 1) - NEAR) / fastest(state) + engineIn(state);
  return need <= days ? null : `${court.name} is ${Math.ceil(need)} days away with three engines, and there ${days <= 1 ? 'is 1 day' : `are ${Math.ceil(days)}`} left.`;
}
/** Why the contract cannot be won any more, in words for the player. Null while it can, or while nobody can tell. A kind of goal that can run out of road has its own case here. */
export function outOfReach(state: GameState): string | null {
  const { goal } = contractOf(state), days = deadlineOf(state) - (state.tick / DAY);
  if (state.mode !== 'contract' || days >= (goal.kind === 'reach' || goal.kind === 'harbour' ? FAR_DAYS : enough())) return null;
  if (goal.kind === 'barrage') return tooLateToFire(state, days);
  if (goal.kind === 'reach' || goal.kind === 'harbour') return tooFar(state, days);
  if (goal.kind !== 'breakOrPeace') return null;
  const both = ['hollum', 'grund'] as const, { trust } = state.relations;
  if (losers(state).flatMap((who) => homeOf(state, who) ?? []).some(({ rock }) => canStrike(state, rock, days))) return null;
  // What one is given costs as much with the other, unless there was nothing left to lose. So together they gain only by truces, a supper, or a find.
  const now = Math.max(MOST_TRUST, trust.hollum + trust.grund), more = both.reduce((sum, who) => sum + trustToCome(state, who, days), FIND * findsToCome(state, days) + (refusedBy(state) === null ? SUPPER : 0));
  return now + more >= 2 * goal.trust ? null : `Nothing of ours can break a command in the ${Math.ceil(days)} ${days <= 1 ? 'day' : 'days'} left, and they will not both trust us by then.`;
}
/** Trust that asking them both to supper can still bring. */
const SUPPER = 2;
/** The most trust that one find can bring with the two of them together. */
export const FIND = 2;
