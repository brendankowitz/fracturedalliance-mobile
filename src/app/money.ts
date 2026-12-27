/** Why the credits go up or down, in words: for the sheet behind the Credits box, and for the line of advice. */
import { CELLS } from '@game/board';
import { BUILDINGS, BUILD_TICKS, DAY, LOAN, TAB, type Kind } from '@game/content';
import { canteenHere, canteenSpot, daily, digging, fits, housesHere, isComfortable, rentsOf, stored, supply, wanting, type Daily, type Lack, type Need } from '@game/colony';
import { isAllOut } from '@game/glue';
import { newBuilding, type Building, type Colony, type GameState } from '@game/state';
import { arrivals, buyer, canBorrow, hauler } from '@game/trade';
import { shortOf } from './story/who';
import { days, lander, theTab } from './tells/words';

export const signed = (n: number): string => { const tenths = Math.round(n * 10) / 10; return `${tenths < 0 ? '−' : tenths > 0 ? '+' : ''}${Math.abs(tenths).toLocaleString('en')}`; };
/** What each person pays, as it is read. */
export const rate = (each: number): string => (each === 0.5 ? '½' : `${each}`);
export const ours = (state: GameState): readonly Colony[] => state.rocks.filter(({ owner }) => owner === 'us');
/** What all our rocks bring or cost in a day, before anything is sold. */
export const balanceOf = (state: GameState): number => ours(state).reduce((sum, colony) => { const { rent, canteen, upkeep } = daily(state, colony); return sum + rent + canteen - upkeep; }, 0);

/** What Helion's tab takes of a good day. */
export const dueOf = (state: GameState): number => Math.min(state.tab, Math.max(0, balanceOf(state)) * TAB.share);
/** What is left of that in our own pocket. */
export const banked = (state: GameState): number => balanceOf(state) - dueOf(state);

export const MAKES: Readonly<Record<Need, Kind>> = { housing: 'habitat', air: 'life', water: 'water' };
/** "3 more places in housing and 2 in air". */
const places = (lacks: readonly Lack[]): string =>
  lacks.map(({ need, places: n }, at) => `${n}${at === 0 ? ` more ${n === 1 ? 'place' : 'places'}` : ''} in ${need}`).join(', ').replace(/, (?=[^,]*$)/, ' and ');
const plenty = (n: number): string => `${n} more ${n === 1 ? 'person' : 'people'}`;

/** Why each person pays what they pay. */
export function whyRent(state: GameState, colony: Colony): string {
  if (colony.people === 0) return 'Nobody lives here.';
  const why = isComfortable(state, colony) ? 'Everyone is comfortable.'
    : `${state.rules.fussy ? 'A festival crowd pays' : 'They pay'} ${rate(rentsOf(state).comfortable)} each once everyone is comfortable.`;
  if (state.crewUnpaid) return `${why} The crew is unpaid, because ${theTab(state)} was full, and that halves it.`;
  return daily(state, colony).halved ? `${why} The red alert halves it for ${days(colony.crossUntil - state.tick)}.` : why;
}

/** What people pay on a rock in a day, for their rooms and in the canteen. */
const paid = ({ rent, canteen }: Daily): number => rent + canteen;
/** What comfort would add to that. */
const gain = (state: GameState, colony: Colony): number => paid(daily(state, colony, true)) - paid(daily(state, colony));
/** The rock where the most is to be gained, or Anvil when everyone is comfortable. */
export const worstOff = (state: GameState): Colony => ours(state).reduce((most, colony) => (gain(state, colony) > gain(state, most) ? colony : most), state.rocks[0]);

/** The one thing that would raise what people pay on a rock, or keep it from falling. */
export function howToRaise(state: GameState, crossed: Colony): string {
  const { owed } = state.loan;
  if (state.crewUnpaid) return `${owed === 0 || buyer(state, state.rocks[0]) === 'odo' ? 'Sell' : owed === 1 ? 'The next crate repays Marlow. After that, sell' : `The next ${owed} crates repay Marlow. After those, sell`} ore for about ${Math.ceil((state.tab - TAB.paid) / TAB.share)} credits. Half of it pays ${theTab(state)}, and at ${TAB.paid} the crew is content again.`;
  // A red alert is forgotten before any of this is done.
  const colony = { ...crossed, crossUntil: 0 }, forgotten = daily(state, crossed).halved ? ' once the red alert is forgotten' : '', now = paid(daily(state, colony)), then = paid(daily(state, colony, true)), what = colony.buildings.some(({ kind }) => kind === 'canteen') ? 'what people pay' : 'rent';
  if (!isComfortable(state, colony)) {
    const lacks = wanting(colony, supply(state, colony, true));
    if (lacks.length === 0) return `Get every building here running. Then everyone is comfortable, and ${what} goes from ${now} to ${then} a day${forgotten}.`;
    return `Make ${places(lacks)}. Then everyone is comfortable, and ${what} goes from ${now} to ${then} a day${forgotten}.${state.rules.seats > 0 ? ' New people fill spare places, so make a few over.' : ''}`;
  }
  // The hauler only lands on Anvil, and whoever gets off takes the room that made the others comfortable.
  const come = colony.rock === 0 ? arrivals(state) : 0, next = { ...colony, people: colony.people + come }, after = paid(daily(state, next));
  const spot = after < now ? null : canteenSpot(state, colony);
  if (spot !== null) { const { brings, days: paidIn } = canteenHere(state, colony, spot); return `A canteen in the right spot would bring ${brings} a day after upkeep, and pay for itself in ${paidIn} days.`; }
  if (come === 0) return 'Nothing more for now. More people would pay more rent.';
  if (after >= now) return `Nothing for now. The next hauler brings ${plenty(come)}, and ${what} goes from ${now} to ${after} a day${forgotten}.`;
  return `The next hauler brings ${plenty(come)}, and it gets crowded: ${what} falls from ${now} to ${after} a day${forgotten}. Make ${places(wanting({ ...colony, people: colony.people + state.rules.seats }, supply(state, colony, true)))} to stay comfortable.`;
}

/** What to do with nothing in the bank. */
export function broke(state: GameState): string {
  const [anvil] = state.rocks, crates = stored(anvil), clock = hauler(state), many = `${crates} ${crates === 1 ? 'crate' : 'crates'}`;
  if (crates > 0) return buyer(state, anvil) !== null ? `No credits left. Open Trade and sell your ${many}.` : `No credits left. You have ${many} to sell when the ${lander(state)} lands, in ${days(clock.ticks)}.`;
  if (digging(state, anvil) > 0) return `No credits left. Your mines are digging for the next ${lander(state)}${clock.docked ? '' : `, in ${days(clock.ticks)}`}.`;
  if (isAllOut(state) && digging({ ...state, crisis: { ...state.crisis, hard: false } }, anvil) > 0) return 'No credits left. Your mines dig again once All out ends.';
  return canBorrow(state) ? `No credits left. Marlow will lend you ${LOAN.credits}: open Trade.` : 'No credits left. Scrap something you can spare.';
}

const EVERY_CELL = Array.from({ length: CELLS }, (_, cell) => cell);
/** The same rock with one more building, finished and running, where it would do best. Null when there is no ground for it. */
function withOne(state: GameState, colony: Colony, kind: Kind): Colony | null {
  const open = EVERY_CELL.filter((cell) => fits(state, colony, kind, cell)), cell = kind === 'habitat' ? open.sort((a, b) => housesHere(state, colony, b) - housesHere(state, colony, a))[0] : open[0];
  const more: Building | null = cell === undefined ? null : { ...newBuilding(state.nextId, kind, cell, BUILD_TICKS), on: true };
  return more === null ? null : { ...colony, buildings: [...colony.buildings, more] };
}
/** What a rock brings in a day once the next hauler has been and everything runs, and whether everyone is comfortable then. */
function afterHauler(state: GameState, colony: Colony): { readonly brings: number; readonly comfortable: boolean } {
  const clock = hauler(state), then = { ...state, tick: state.tick + (clock.docked ? state.rules.haulerEvery * DAY - clock.ticks : clock.ticks) }, s = supply(then, colony, true);
  const next = { ...colony, people: colony.people + (colony.rock === 0 ? arrivals(then, s) : 0) }, comfortable = wanting(next, s).length === 0, { rent, canteen, upkeep } = daily(then, next, comfortable);
  return { brings: rent + canteen - upkeep, comfortable };
}
/** What to add so that rent pays for more than it costs, and goes on doing so once the next hauler has brought more people. Null when nothing would. */
function worthAdding(state: GameState, colony: Colony): readonly Kind[] | null {
  const [most] = wanting(colony, supply(state, colony, true)), kinds: Kind[] = most === undefined ? [] : [MAKES[most.need]];
  let more: Colony | null = colony;
  for (const kind of kinds) more = more && withOne(state, more, kind);
  if (more === null) return null;
  let plan = supply(state, more, true);
  if (plan.powerUsed > plan.power) {
    more = withOne(state, more, 'solar');
    if (more === null) return null;
    kinds.unshift('solar');
    plan = supply(state, more, true);
  }
  if (plan.powerUsed > plan.power || plan.workersUsed > colony.people) return null;
  const { brings, comfortable } = afterHauler(state, more), { rent, canteen, upkeep } = daily(state, colony);
  return comfortable && brings > Math.max(rent + canteen - upkeep, afterHauler(state, colony).brings) ? kinds : null;
}

/** Says when upkeep goes on the tab, once the credits will not last until the next hauler. */
export function runsOut(state: GameState): string | null {
  const balance = balanceOf(state), clock = hauler(state);
  if (balance >= 0 || state.crewUnpaid || clock.docked) return null;
  // Upkeep is paid as each day ends.
  const left = (Math.floor(state.credits / -balance) + 1) * DAY - state.tick % DAY, [anvil] = state.rocks;
  // People pay in full again before that, once a red alert is forgotten.
  if (left >= clock.ticks || ours(state).some((colony) => daily(state, colony).halved && colony.crossUntil <= state.tick + left)) return null;
  return `Losing ${-balance} a day. In ${days(left)} upkeep goes on ${theTab(state)}.${buyer(state, anvil) === 'odo' && stored(anvil) > 0 ? ` ${shortOf('hollum', state)} buys ore: open Trade.` : ''}`;
}

/** Says why more goes out than comes in and what to do about it, or null while it does not or nothing about the rent would help. */
export function moneyAdvice(state: GameState, colony: Colony): string | null {
  if (state.crewUnpaid) return `The crew is unpaid and pays half rent. Sell ore until ${theTab(state)} is down to ${TAB.paid}.`;
  const { crowded, comfortable } = rentsOf(state), balance = balanceOf(state);
  if (colony.people === 0 || balance >= 0) return null;
  const losing = `Losing ${-balance} a day`;
  if (daily(state, colony).halved) return `${losing}. The red alert halves rent for ${days(colony.crossUntil - state.tick)}.`;
  const add = isComfortable(state, colony) ? null : worthAdding(state, colony);
  // Rent cannot cover it, so ore has to. What brings more of that is for the rest of the advice to say.
  if (add === null) return null;
  const names = add.map((kind) => (kind === 'solar' ? 'solar' : `a ${BUILDINGS[kind].name.toLowerCase()}`));
  return `${losing}. Each pays ${rate(crowded)}, or ${rate(comfortable)} with room to spare. ${names.length === 0 ? 'Get every building running' : `Add ${names.join(', then ')}`}.`;
}
