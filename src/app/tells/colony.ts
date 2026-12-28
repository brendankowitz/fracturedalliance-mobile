import { beltRock, homes, moveTrip, NO_ROOM, NONE_SPARE, type Trip } from '@game/belt';
import { isComfortable, lacking, rentsOf, roomIn, supply, tightest, type Supply } from '@game/colony';
import { BUILDINGS, DAY, ORE, type Kind } from '@game/content';
import { markOn } from '@game/glue';
import { wayBetween } from '@game/pieces';
import { landsIn } from '@game/plans';
import { at, colonyAt, type Colony, type GameState } from '@game/state';
import { canBorrow, hauler } from '@game/trade';
import { broke, MAKES, moneyAdvice, runsOut } from '../money';
import { nameOf } from './belt';
import { canAdd, refineryPays, toAdd } from './build';
import type { Tells } from './tells';
import { days, lander, people } from './words';

/** Whether anybody of ours is on the way there. */
export const areComing = (state: GameState, rock: number): boolean => state.belt.journeys.some(({ kind, side, to }) => kind === 'settlers' && side === 'us' && to === rock);
/** Buildings that have waited a day for want of something. */
const idle = (state: GameState, { buildings }: Colony): boolean => buildings.some((b) => b.built >= DAY && !b.hurt && !b.on && b.shut !== true && markOn(state, b) !== 'glue');
const hasPower = ({ power, powerUsed }: Supply): boolean => powerUsed + 1 <= power;
/** Whether another mine here waits for people alone. */
const wantsMiners = (state: GameState, colony: Colony): boolean => lacking(state, colony, 'mine')?.includes('worker') === true && roomIn(supply(state, colony, true)) > colony.people;
/** Whether a rock of ours where the hauler brings nobody has work or room for people, and nobody to send there but us. The advice and the card for it both go by this. */
export function wantsPeople(state: GameState, colony: Colony): boolean {
  if (colony.rock === 0 || colony.owner !== 'us') return false;
  const now = supply(state, colony);
  return colony.people === 0 || (idle(state, colony) && hasPower(now) && roomIn(now) > colony.people) || wantsMiners(state, colony);
}
/** The rock of ours that can send people there now, or else the one that comes closest to it. `refused` is what is in the way there, and names the rock. */
export function sendersTo(state: GameState, to: number): { readonly from: number; readonly trip: Trip; readonly refused: string | null } | null {
  const order = (trouble: string | null): number => (trouble === null ? 0 : trouble === NO_ROOM ? 1 : trouble === NONE_SPARE ? 3 : 2);
  const [best] = homes(state).filter(({ rock }) => rock !== to).map(({ rock }) => ({ from: rock, trip: moveTrip(state, rock, to) })).sort((a, b) => order(a.trip.trouble) - order(b.trip.trouble));
  if (best === undefined) return null;
  const { trouble } = best.trip;
  return { ...best, refused: trouble === NO_ROOM ? `No room on ${nameOf(state, to)}` : trouble === NONE_SPARE ? `Too few on ${nameOf(state, best.from)}` : trouble };
}
/** Whether they can be sent from the panel under the rock. What may cost somebody on the way is shown in Scan. */
export const isBeside = (state: GameState, from: number, to: number): boolean => wayBetween(state, from, to) !== null;

/** How more people get to a rock of ours where the hauler brings nobody: what can be done about it now, or what is in the way. */
function peopleFor(state: GameState, { rock, people: there }: Colony): string {
  if (areComing(state, rock)) return there === 0 ? 'Our people are on their way over.' : 'More of our people are on their way over.';
  const best = sendersTo(state, rock), trouble = best === null ? NONE_SPARE : best.trip.trouble;
  if (best !== null && trouble === null) return `Send ${there === 0 ? 'people' : 'more'} over${isBeside(state, best.from, rock) ? '' : ', in Scan'}.`;
  if (trouble === NO_ROOM) return `There is no room for ${there === 0 ? 'anybody' : 'more people'} yet.`;
  return trouble === null || trouble === NONE_SPARE ? 'No other rock of ours can spare anybody yet.' : `Sending people over costs a toll. ${trouble}.`;
}

export const colonyTells: Tells = {
  notes: {
    left: (event, state) => `${people(event.people)} left ${event.rock === 0 ? 'the colony' : beltRock(state, event.rock)?.name ?? 'the colony'}.`,
    built(event, state) {
      const colony = colonyAt(state, event.rock), b = colony === undefined ? undefined : at(colony, event.cell);
      return b === undefined ? null : `${BUILDINGS[b.kind].name} is running.`;
    },
    plansOrdered: ({ kind }, state) => `Ordered. The ${lander(state)} brings the plans in ${days(landsIn(state, kind))}.`,
    plansCopied: ({ kind }) => `${BUILDINGS[kind].name} plans, smelling of coffee.`,
    plansLanded: ({ kinds }) => `The ${kinds.map((kind) => BUILDINGS[kind].name.toLowerCase()).join(' and ')} plans are here.`,
    dry: () => 'A seam has run dry. Scrap the mine that stands on it.',
    salvaged: (event) => `${event.crates} ${event.crates === 1 ? 'crate' : 'crates'} of ${ORE[event.ore].name.toLowerCase()} saved from the wreck.`,
  },
  cues: {
    placed: { name: 'place' }, plansOrdered: { name: 'sell', pitch: -4 }, plansCopied: { name: 'sell', pitch: -4 }, plansLanded: { name: 'built', pitch: 5 }, built: { name: 'built' }, repaired: { name: 'built', pitch: 3 }, scrapped: { name: 'place', pitch: -5 }, dug: { name: 'dig' },
    alert: { name: 'siren', pitch: 2 }, powerCut: { name: 'powerCut' }, dry: { name: 'powerCut', pitch: 4 }, salvaged: { name: 'sell', pitch: -3 },
  },
  urgent(state, colony) {
    const now = supply(state, colony), hurt = colony.buildings.some((b) => b.hurt);
    if (hurt && state.credits < state.rules.repairCost) return canBorrow(state) ? 'No money for repairs. Marlow will lend you some: open Trade.' : 'No money for repairs. Scrap something you can spare.';
    if (hurt) return 'Tap whatever is smoking to repair it.';
    const glued = (kind: Kind): boolean => colony.buildings.some((b) => b.kind === kind && markOn(state, b) === 'glue'), first = (kind: Kind): string => `Tap the glued ${BUILDINGS[kind].name.toLowerCase()}, and our people go there first.`;
    if (colony.people > Math.min(now.air, now.water)) {
      const need = now.air < now.water ? 'air' : 'water';
      // The hauler only lands on the first of our rocks. From the others people leave without it.
      return `Not enough ${need}. ${glued(MAKES[need]) ? first(MAKES[need]) : colony.rock === 0 ? `People will leave on the next ${lander(state)}.` : 'People will leave if this goes on.'}`;
    }
    if (colony.rock !== 0 && colony.people === 0) return areComing(state, colony.rock) ? peopleFor(state, colony) : `Nobody lives here. ${peopleFor(state, colony)}`;
    if (idle(state, colony)) {
      if (!hasPower(now)) return `Some buildings have no power. ${glued('solar') ? first('solar') : 'Add solar.'}`;
      if (state.quick.scenario === 'owned') return 'Some buildings have no workers. Tap one you can spare, and shut it.';
      // The hauler only ever brings people to the first of our rocks.
      return wantsPeople(state, colony) && roomIn(now) > colony.people ? `Too few workers here. ${peopleFor(state, colony)}` : 'Some buildings have no workers. Make room for more people.';
    }
    // Before a full store, which is the same thing said without the way out.
    return state.credits < 1 ? broke(state) : null;
  },
  calm(state, colony) {
    const plan = supply(state, colony, true), clock = hauler(state), money = moneyAdvice(state, colony), dry = runsOut(state);
    if (!colony.buildings.some((b) => b.kind === 'mine')) return 'Pick Mine, then tap a glowing seam.';
    if (dry !== null) return dry;
    if (state.crewUnpaid) return money;
    // Even one that has to be saved for goes first: a third mine would take the two workers, and bring half as much.
    const refinery = refineryPays(state, colony) ? toAdd(state, colony, 'refinery') : null;
    if (refinery !== null) return `${refinery} It doubles the 2 mines it touches.`;
    if (canAdd(state, colony, 'mine')) return 'You could run another mine.';
    if (lacking(state, colony, 'mine')?.includes('power') === true && canAdd(state, colony, 'solar')) return 'More power would run another mine. Add solar.';
    if (money !== null) return money;
    if (lacking(state, colony, 'mine')?.includes('worker') === true) {
      if (state.rules.seats === 0 && state.quick.scenario !== null) return state.quick.scenario === 'owned' ? null : roomIn(plan) > colony.people ? 'More hands would run another mine. The Hollum bring some, when their ship is full.' : 'Make room for more people. The Hollum bring some, when their ship is full.';
      if (roomIn(plan) > colony.people) return wantsPeople(state, colony) ? `Another mine needs more people. ${peopleFor(state, colony)}` : `More people arrive on the next hauler, in ${days(clock.docked ? state.rules.haulerEvery * DAY - clock.ticks : clock.ticks)}.`;
      const need = tightest(plan);
      return `The colony is out of ${need}. ${toAdd(state, colony, MAKES[need]) ?? ''}`.trimEnd();
    }
    return isComfortable(state, colony) ? `People are comfortable, and pay ${rentsOf(state).comfortable} each a day.` : null;
  },
};
