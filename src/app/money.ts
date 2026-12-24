/** Why the credits go up or down, in words: for the sheet behind the Credits box, and for the line of advice. */
import { BUILDINGS, LOAN, type Kind } from '@game/content';
import { canteenHere, canteenSpot, daily, digging, isComfortable, rentsOf, stored, supply, wanting, type Daily, type Lack, type Need } from '@game/colony';
import type { Colony, GameState } from '@game/state';
import { arrivals, buyer, canBorrow, hauler } from '@game/trade';
import { days } from './tells/words';

export const signed = (n: number): string => `${n < 0 ? '−' : n > 0 ? '+' : ''}${Math.abs(n).toLocaleString('en')}`;
/** What each person pays, as it is read. */
export const rate = (each: number): string => (each === 0.5 ? '½' : `${each}`);
export const ours = (state: GameState): readonly Colony[] => state.rocks.filter(({ owner }) => owner === 'us');
/** What all our rocks bring or cost in a day, before anything is sold. */
export const balanceOf = (state: GameState): number => ours(state).reduce((sum, colony) => { const { rent, canteen, upkeep } = daily(state, colony); return sum + rent + canteen - upkeep; }, 0);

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
  return daily(state, colony).halved ? `${why} The red alert halves it for ${days(colony.crossUntil - state.tick)}.` : why;
}

/** What people pay on a rock in a day, for their rooms and in the canteen. */
const paid = ({ rent, canteen }: Daily): number => rent + canteen;
/** What comfort would add to that. */
const gain = (state: GameState, colony: Colony): number => paid(daily(state, colony, true)) - paid(daily(state, colony));
/** The rock where the most is to be gained, or Anvil when everyone is comfortable. */
export const worstOff = (state: GameState): Colony => ours(state).reduce((most, colony) => (gain(state, colony) > gain(state, most) ? colony : most), state.rocks[0]);

/** The one thing that would raise what people pay on a rock, or keep it from falling. */
export function howToRaise(state: GameState, colony: Colony): string {
  const now = paid(daily(state, colony)), then = paid(daily(state, colony, true)), what = colony.buildings.some(({ kind }) => kind === 'canteen') ? 'what people pay' : 'rent';
  if (!isComfortable(state, colony)) {
    const lacks = wanting(colony, supply(state, colony, true));
    if (lacks.length === 0) return `Get every building here running. Then everyone is comfortable, and ${what} goes from ${now} to ${then} a day.`;
    return `Make ${places(lacks)}. Then everyone is comfortable, and ${what} goes from ${now} to ${then} a day. New people fill spare places, so make a few over.`;
  }
  // The hauler only lands on Anvil, and whoever gets off takes the room that made the others comfortable.
  const come = colony.rock === 0 ? arrivals(state) : 0, next = { ...colony, people: colony.people + come }, after = paid(daily(state, next));
  const spot = after < now ? null : canteenSpot(state, colony);
  if (spot !== null) { const { brings, days: paidIn } = canteenHere(state, colony, spot); return `A canteen in the right spot would bring ${brings} a day after upkeep, and pay for itself in ${paidIn} days.`; }
  if (come === 0) return 'Nothing more for now. More people would pay more rent.';
  if (after >= now) return `Nothing for now. The next hauler brings ${plenty(come)}, and ${what} goes from ${now} to ${after} a day.`;
  return `The next hauler brings ${plenty(come)}, and it gets crowded: ${what} falls from ${now} to ${after} a day. Make ${places(wanting({ ...colony, people: colony.people + state.rules.seats }, supply(state, colony, true)))} to stay comfortable.`;
}

/** What to do with nothing in the bank. */
export function broke(state: GameState): string {
  const [anvil] = state.rocks, crates = stored(anvil), clock = hauler(state), many = `${crates} ${crates === 1 ? 'crate' : 'crates'}`;
  if (crates > 0) return buyer(state, anvil) !== null ? `No credits left. Open Trade and sell your ${many}.` : `No credits left. You have ${many} to sell when the hauler lands, in ${days(clock.ticks)}.`;
  if (digging(state, anvil) > 0) return `No credits left. Your mines are digging for the next hauler${clock.docked ? '' : `, in ${days(clock.ticks)}`}.`;
  return canBorrow(state) ? `No credits left. Marlow will lend you ${LOAN.credits}: open Trade.` : 'No credits left. Scrap something you can spare.';
}

/** Says why more goes out than comes in and what to do about it, or null while it does not. `canStand` tells whether there is ground for a building. */
export function moneyAdvice(state: GameState, colony: Colony, canStand: (kind: Kind) => boolean): string | null {
  const { halved } = daily(state, colony), { crowded, comfortable } = rentsOf(state), balance = balanceOf(state);
  if (colony.people === 0 || balance >= 0) return null;
  const losing = `Losing ${-balance} a day`, [most] = wanting(colony, supply(state, colony, true));
  if (halved) return `${losing}. The red alert halves rent for ${days(colony.crossUntil - state.tick)}.`;
  if (isComfortable(state, colony)) return `${losing}, though everyone is comfortable. Selling ore has to pay for it.`;
  const add = most === undefined ? 'Get every building running.' : canStand(MAKES[most.need]) ? `Add a ${BUILDINGS[MAKES[most.need]].name.toLowerCase()}.` : `Make more ${most.need}.`;
  return `${losing}. Each pays ${rate(crowded)}, or ${rate(comfortable)} with room to spare. ${add}`;
}
