/** When the calls of contract 7 come in the new story. What is said at the gate, and after it, is no call. */
import { isAtHarbour } from '@game/harbour';
import { DAY } from '@game/content';
import { dayOf, type GameState } from '@game/state';
import type { ContractCalls, When } from '../call';

/** The day after the harbour first came for us, or later by so many days. */
const attacked = (state: GameState, days = 0): boolean => { const { last } = state.relations.raids.hollum; return last !== null && state.tick > last + days * DAY; };
const onTheWay = (day: number): When => (s) => !isAtHarbour(s) && dayOf(s) >= day;

export const contract7: ContractCalls = {
  when: {
    '7-hello': () => true,
    '7-wren': () => true,
    '7-friend-vex': (s) => s.tale?.vex === 'asked' && attacked(s),
    '7-friend-elder': (s) => s.tale?.elder === 'asked' && attacked(s),
    '7-alone-vex': (s) => s.tale?.vex === 'stormed' && attacked(s),
    '7-alone-elder': (s) => s.tale?.elder === 'pushed' && attacked(s, 1),
    '7-crew': onTheWay(30),
    '7-helion': onTheWay(45),
    '7-odo': onTheWay(60),
    '7-late': onTheWay(90),
  },
};
