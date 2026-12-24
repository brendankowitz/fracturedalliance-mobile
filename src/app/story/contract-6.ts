import { LENT, refusedBy, type Loan, type Party } from '@game/sides';
import { contractOf, dayOf, type GameState } from '@game/state';
import type { ContractCalls, When } from './call';

const SHIPS: Readonly<Record<Party | 'nobody', string>> = { hollum: 'Odo lends three quick ships', grund: 'The Elder lends three slow, tough ships', nobody: 'The crew find two old ships' };
const SILO: Readonly<Record<Party | 'nobody', string>> = { hollum: 'Odo lends', grund: 'The Elder lends', nobody: 'The crew find' };
const lends = ({ sides: { loan } }: GameState, ally: Party | 'nobody'): string => (loan === 'ships' ? `${SHIPS[ally]}.` : `${SILO[ally]} a silo and ${LENT.missiles.length} missiles.`);
/** The trust with whoever is refused has gone down only once the answer is given, so this says what it will be. */
const costs = (state: GameState, who: Party): string => { const now = state.relations.trust[who]; return `Trust with ${who === 'hollum' ? 'Odo' : 'the Elder'} goes from ${now} to ${Math.max(0, now - 1)}`; };
const firstRaid = (state: GameState): number => contractOf(state).sides?.first ?? 0;

const lent = (loan: Loan, ally: Party | 'nobody'): When => ({ sides }) => sides.lent && sides.loan === loan && sides.ally === ally;

/** Crossfire. Both call at once, and then there is a choice that cannot be taken back. */
export const contract6: ContractCalls = {
  when: {
    '6-elder': () => true,
    '6-odo': () => true,
    '6-choose': () => true,
    '6-ships-elder': lent('ships', 'grund'),
    '6-ships-odo': lent('ships', 'hollum'),
    '6-ships-crew': lent('ships', 'nobody'),
    '6-missiles-elder': lent('missiles', 'grund'),
    '6-missiles-odo': lent('missiles', 'hollum'),
    '6-missiles-crew': lent('missiles', 'nobody'),
    '6-engines': (s) => dayOf(s) >= (contractOf(s).later?.engine ?? 0),
    '6-supper': (s) => s.sides.ally === 'nobody' && dayOf(s) >= 50,
    '6-half': (s) => dayOf(s) >= 75,
    '6-near': (s) => refusedBy(s) === null && s.relations.trust.hollum >= 4 && s.relations.trust.grund >= 3,
  },
  deeds: { 'side-elder': [{ type: 'side', ally: 'grund' }], 'side-odo': [{ type: 'side', ally: 'hollum' }], 'side-nobody': [{ type: 'side', ally: 'nobody' }] },
  sure: {
    'side-elder': (s) => `${costs(s, 'hollum')}, and his ships come from day ${firstRaid(s)}. ${lends(s, 'grund')}`,
    'side-odo': (s) => `${costs(s, 'grund')}, and their ships come from day ${firstRaid(s)}. ${lends(s, 'hollum')}`,
    'side-nobody': (s) => `Costs no trust now. From day ${firstRaid(s)} whoever trusts us less sends ships, until they sign a truce. ${lends(s, 'nobody')}`,
  },
};
