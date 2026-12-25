import { beltRock } from '@game/belt';
import { costToBuild, isComfortable, lacking, rentsOf, roomIn, supply, tightest } from '@game/colony';
import { BUILDINGS, DAY, ORE } from '@game/content';
import { landsIn } from '@game/plans';
import { at, colonyAt } from '@game/state';
import { canBorrow, hauler } from '@game/trade';
import { broke, MAKES, moneyAdvice, runsOut } from '../money';
import { canAdd, refineryPays, toAdd } from './build';
import type { Tells } from './tells';
import { days, people } from './words';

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
    if (colony.people > Math.min(now.air, now.water)) return `Not enough ${now.air < now.water ? 'air' : 'water'}. People will leave on the next hauler.`;
    if (colony.buildings.some((b) => b.built >= DAY && !b.hurt && !b.on)) return now.powerUsed + 1 > now.power ? 'Some buildings have no power. Add solar.' : 'Some buildings have no workers. Make room for more people.';
    // Before a full store, which is the same thing said without the way out.
    return state.credits < 1 ? broke(state) : null;
  },
  calm(state, colony) {
    const plan = supply(state, colony, true), clock = hauler(state), money = moneyAdvice(state, colony), dry = runsOut(state);
    if (!colony.buildings.some((b) => b.kind === 'mine')) return 'Pick Mine, then tap a glowing seam.';
    if (dry !== null) return dry;
    if (state.crewUnpaid) return money;
    const ask = refineryPays(state, colony) ? toAdd(state, colony, 'refinery') : null, refinery = ask === null ? null : `${ask} It doubles the 2 mines it touches.`;
    if (refinery !== null && state.credits >= costToBuild(state, 'refinery')) return refinery;
    // Better a mine today than a refinery that has to be saved for.
    if (canAdd(state, colony, 'mine')) return 'You could run another mine.';
    if (refinery !== null) return refinery;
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
