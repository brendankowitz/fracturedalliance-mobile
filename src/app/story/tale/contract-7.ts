/** When the calls of contract 7 come in the new story. What is said at the gate, and after it, is no call. */
import { DAY } from '@game/content';
import { isAtHarbour } from '@game/harbour';
import { raidsBy } from '@game/relations';
import { dayOf, type GameState, type Rival } from '@game/state';
import type { ContractCalls, When } from '../call';

/** How often the harbour has come for us. The next raid is planned as soon as one is over, so those that are still to come do not count. While they are here nobody rings. */
const raids = (state: GameState): number => state.relations.raids.hollum.sent - raidsBy(state, 'hollum').length;
/** Their ships fly beside ours. They stay for a day or so after a raid. */
const areBeside = (who: Rival): When => ({ rocks: [anvil] }) => anvil.ships.some(({ side, colours }) => side === 'us' && colours === who);
/** Whether no raid was over, and nobody asked for crates, for so many days. The small orders keep count of that, and they leave a week between two of them. */
const isQuiet = ({ orders: { small }, tick }: GameState, days: number): boolean => small !== undefined && tick - small.since >= days * DAY;
const onTheWay = (day: number): When => (s) => !isAtHarbour(s) && dayOf(s) >= day;

export const contract7: ContractCalls = {
  when: {
    '7-hello': () => true,
    '7-wren': () => true,
    '7-empty-hall': () => true, '7-empty-chairs': () => true,
    '7-pushed-vex': onTheWay(2),
    '7-friend-vex': areBeside('kryll'), '7-friend-elder': areBeside('grund'),
    '7-alone-vex': (s) => raids(s) > 0, '7-alone-elder': (s) => raids(s) > 1,
    '7-crew': onTheWay(30),
    // Both roads are quiet from about day 34 to 45. It is about the same ship as the call after the second raid, so there are a few days between them.
    '7-lamp': (s, charter) => onTheWay(38)(s, charter) && raids(s) > 1 && isQuiet(s, 4),
    '7-helion': onTheWay(45),
    '7-odo': onTheWay(60),
    '7-late': onTheWay(90),
  },
};
