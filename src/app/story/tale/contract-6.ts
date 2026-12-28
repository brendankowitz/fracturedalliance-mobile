import { isFlagship } from '@game/fleet';
import { joinLacks, wouldCome } from '@game/joining';
import { homeOf } from '@game/relations';
import { contractOf, dayOf, type GameState } from '@game/state';
import type { ContractCalls, When } from '../call';
import { contract6 as old } from '../contract-6';

const from = (day: number): When => (s) => dayOf(s) >= day;
const comeForUs = ({ rocks: [anvil] }: GameState): boolean => anvil.ships.some(({ side }) => side === 'hollum');
/** Late, because one more ship from the first raid on would win it for anybody. */
const hasNoShips: When = (s) => dayOf(s) >= 60 && s.fleet.ships.every(isFlagship);
/** What the crew say of turrets, and of a damaged command centre, is as true here as it was in the old story. */
const { '6-bare': bare = () => false, '6-hurt': hurt = () => false } = old.when;

/** The way to the Elder. Both ways to win them begin on Scan, at their rock, and nothing that is said here decides between them. */
export const contract6: ContractCalls = {
  alarms: ['6-raid', '6-bare', '6-hurt'],
  when: {
    '6-hello': () => true, '6-money-vex': () => true, '6-money-crew': () => true, '6-home-vex': () => true, '6-home-you': () => true,
    // One after another.
    '6-elder': from(3), '6-wren': from(3), '6-choose': from(3),
    '6-ships-vex': hasNoShips, '6-ships-crew': hasNoShips,
    '6-raid': comeForUs,
    '6-bare': bare, '6-hurt': hurt,
    '6-engines': (s) => dayOf(s) >= (contractOf(s).later?.engine ?? 0),
    // It is asked once, so not before it can be paid for. Any earlier, and it would win them for whoever they did not like.
    '6-ask-roof': (s) => dayOf(s) >= 25 && s.rocks[0].stores.verdite >= 10 && s.relations.trust.grund < (contractOf(s).joins?.trust ?? 0),
    '6-ask-raid': (s) => s.joining.held > 0 && !comeForUs(s),
    '6-ask-read': wouldCome,
    '6-push-start': (s) => { const home = homeOf(s, 'grund'); return home !== undefined && !wouldCome(s) && joinLacks(s, home.rock, 'pushed') === null; },
    '6-gunship-home': from(14), '6-gunship-adrift': from(14), '6-gunship-sorry': from(14), '6-gunship-bread': from(14),
    '6-soup': from(10), '6-late': from(80),
  },
};
