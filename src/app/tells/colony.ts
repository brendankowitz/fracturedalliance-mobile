import { beltRock } from '@game/belt';
import { CELLS } from '@game/board';
import { canBuild, fits, isComfortable, lacking, rentsOf, roomIn, supply, tightest } from '@game/colony';
import { BUILDINGS, DAY, ORE, type Kind } from '@game/content';
import { markOn } from '@game/glue';
import { landsIn } from '@game/plans';
import { at, colonyAt, type Colony, type GameState } from '@game/state';
import { canBorrow, hauler } from '@game/trade';
import { broke, MAKES, moneyAdvice } from '../money';
import type { Tells } from './tells';
import { days, people } from './words';

const EVERY_CELL = Array.from({ length: CELLS }, (_, cell) => cell);
const somewhere = (state: GameState, colony: Colony, kind: Kind): boolean => EVERY_CELL.some((cell) => fits(state, colony, kind, cell));
const canAdd = (state: GameState, colony: Colony, kind: Kind): boolean => EVERY_CELL.some((cell) => canBuild(state, colony, kind, cell));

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
    if (colony.buildings.some((b) => b.built >= DAY && !b.hurt && !b.on && markOn(state, b) !== 'glue')) return now.powerUsed + 1 > now.power ? `Some buildings have no power. ${glued('solar') ? first('solar') : 'Add solar.'}` : 'Some buildings have no workers. Make room for more people.';
    // Before a full store, which is the same thing said without the way out.
    return state.credits < 1 ? broke(state) : null;
  },
  calm(state, colony) {
    const plan = supply(state, colony, true), clock = hauler(state), money = moneyAdvice(state, colony);
    if (!colony.buildings.some((b) => b.kind === 'mine')) return 'Pick Mine, then tap a glowing seam.';
    if (canAdd(state, colony, 'mine')) return 'You could run another mine.';
    if (lacking(state, colony, 'mine')?.includes('power') === true && canAdd(state, colony, 'solar')) return 'More power would run another mine. Add solar.';
    if (money !== null) return money;
    if (lacking(state, colony, 'mine')?.includes('worker') === true) {
      if (roomIn(plan) > colony.people) return `More people arrive on the next hauler, in ${days(clock.docked ? state.rules.haulerEvery * DAY - clock.ticks : clock.ticks)}.`;
      const need = tightest(plan), kind = MAKES[need];
      return somewhere(state, colony, kind) ? `The colony is out of ${need}. Add a ${BUILDINGS[kind].name.toLowerCase()}.` : `The colony is out of ${need}.`;
    }
    return isComfortable(state, colony) ? `People are comfortable, and pay ${rentsOf(state).comfortable} each a day.` : null;
  },
};
