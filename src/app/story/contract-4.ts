import { DAY } from '@game/content';
import { atPeace, canSign, dealWith, TRUCE_TRUST } from '@game/relations';
import { dayOf, underAttack, type GameState } from '@game/state';
import type { ContractCalls } from './call';

const raidsBy = (s: GameState, n: number): boolean => { const { sent, last } = s.relations.raids.kryll; return sent >= n && last !== null && s.tick > last + DAY && !underAttack(s.rocks[0]); };

export const contract4 = {
  when: {
    '4-hello': () => true,
    '4-truce': (s) => dayOf(s) >= 5 && s.relations.trust.kryll < TRUCE_TRUST,
    '4-orders': (s, { path }) => dayOf(s) >= 8 && !path.includes('3b'),
    // Not before both are really there.
    '4-freight': (s) => s.belt.routes.some(({ lent }) => lent),
    '4-alarm': ({ raid, belt, relations, rocks: [anvil] }) => !underAttack(anvil) && relations.raids.kryll.sent <= 1 && (raid.coming.some(({ who, rock }) => who === 'kryll' && rock === 0) || belt.journeys.some(({ kind, side, to }) => kind === 'raid' && side === 'kryll' && to === 0)),
    '4-why': (s) => s.relations.demands.made >= 2 && s.relations.demands.due === null,
    '4-sign': (s) => canSign(s, 'kryll'),
    '4-deal': (s) => atPeace(s, 'kryll') && dealWith(s, 'kryll') === undefined,
    '4-odo': (s) => dayOf(s) >= 65,
    '4-agent': (s) => dayOf(s) >= 80,
    '4-elder': (s) => raidsBy(s, 2),
  },
  deeds: { truce: [{ type: 'truce', who: 'kryll' }], deal: [{ type: 'deal', who: 'kryll' }] },
} satisfies ContractCalls;
