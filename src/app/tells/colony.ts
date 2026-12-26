import { beltRock } from '@game/belt';
import { isComfortable, lacking, rentsOf, roomIn, supply, tightest } from '@game/colony';
import { BUILD_TICKS, BUILDINGS, DAY, ORE, type Kind } from '@game/content';
import { markOn } from '@game/glue';
import { placeOf } from '@game/pieces';
import { landsIn } from '@game/plans';
import { at, colonyAt, type Colony, type GameState } from '@game/state';
import { canBorrow, hauler } from '@game/trade';
import { broke, MAKES, moneyAdvice, runsOut } from '../money';
import { canAdd, refineryPays, toAdd } from './build';
import type { Tells } from './tells';
import { days, people } from './words';

/** Whether anybody of ours is on the way there. */
export const areComing = (state: GameState, rock: number): boolean => state.belt.journeys.some(({ kind, side, to }) => kind === 'settlers' && side === 'us' && to === rock);
/** Whether nothing here stands still for want of people. */
export const isStaffed = ({ buildings, people: there }: Colony): boolean => there > 0 && buildings.every(({ built, hurt, on }) => built < BUILD_TICKS || hurt || on);

export const colonyTells: Tells = {
  notes: {
    left: (event, state) => `${people(event.people)} left ${event.rock === 0 ? 'the colony' : beltRock(state, event.rock)?.name ?? 'the colony'}.`,
    built(event, state) {
      const colony = colonyAt(state, event.rock), b = colony === undefined ? undefined : at(colony, event.cell);
      return b === undefined ? null : `${BUILDINGS[b.kind].name} is running.`;
    },
    plansOrdered: ({ kind }, state) => `Ordered. The hauler brings the plans in ${days(landsIn(state, kind))}.`,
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
      return `Not enough ${need}. ${glued(MAKES[need]) ? first(MAKES[need]) : 'People will leave on the next hauler.'}`;
    }
    if (colony.rock !== 0 && colony.people === 0) return areComing(state, colony.rock) ? 'Our people are on their way over.' : `Nobody lives here. Send people over${placeOf(state, colony.rock) === null ? ', in Scan' : ''}.`;
    if (colony.buildings.some((b) => b.built >= DAY && !b.hurt && !b.on && markOn(state, b) !== 'glue')) {
      if (now.powerUsed + 1 > now.power) return `Some buildings have no power. ${glued('solar') ? first('solar') : 'Add solar.'}`;
      // The hauler only ever brings people to the first of our rocks.
      return colony.rock !== 0 && roomIn(now) > colony.people ? `Too few workers here. Send more over${placeOf(state, colony.rock) === null ? ', in Scan' : ''}.` : 'Some buildings have no workers. Make room for more people.';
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
      if (roomIn(plan) > colony.people) return `More people arrive on the next hauler, in ${days(clock.docked ? state.rules.haulerEvery * DAY - clock.ticks : clock.ticks)}.`;
      const need = tightest(plan);
      return `The colony is out of ${need}. ${toAdd(state, colony, MAKES[need]) ?? ''}`.trimEnd();
    }
    return isComfortable(state, colony) ? `People are comfortable, and pay ${rentsOf(state).comfortable} each a day.` : null;
  },
};
