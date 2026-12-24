/** The captains, blueprints and skies that touch ships, missiles or the money for them, in the two contracts of the war. */
import { expect, it } from 'vitest';
import type { ContractId } from '@game/contracts';
import { newGame } from '@game/newGame';
import { PLAIN, type Setup } from '@game/rules';
import type { GameState } from '@game/state';
import { admiral, COLONY, SILOS, strategist, type Order } from './captain';
import { besides, play } from './player';

const SEEDS = [1, 2, 3, 4, 5, 6];
const RACKED: Order = ['fighter', ['gun', 'rack']], SHIELDED: Order = ['fighter', ['gun', 'shield']];
const fleet = (...orders: readonly Order[]) => () => admiral(orders, { after: 9 }), five = fleet(RACKED, RACKED, RACKED, RACKED, RACKED);
/** Half a hull is what a shield part is for. */
const guarded = fleet(RACKED, SHIELDED, RACKED, SHIELDED, RACKED);

const WARS: readonly (readonly [string, ContractId, Partial<Setup>, () => (state: GameState) => void])[] = [
  ['5a with the racer', '5a', { captain: 'racer' }, five],
  ['5a with glass cannons', '5a', { blueprints: ['glass'] }, guarded],
  ['5a in the dust', '5a', { condition: 'dust' }, five],
  ['5a at a festival', '5a', { condition: 'festival' }, five],
  ['5b with split warheads', '5b', { blueprints: ['split'] }, strategist],
  ['5b with the botanist', '5b', { captain: 'botanist' }, strategist],
  ['5b in deep frost', '5b', { condition: 'frost' }, strategist],
  ['5b with hungry guns', '5b', { blueprints: ['hungry'] }, strategist],
];
it.each(WARS)('is no trap: %s', (_, contract, setup, how) => {
  const won = SEEDS.filter((seed) => play(newGame(contract, seed, { ...PLAIN, ...setup }), contract === '5a' ? COLONY : SILOS, 0.5, true, Infinity, besides(how(), true)).state.result === 'won');
  expect(won.length).toBeGreaterThanOrEqual(4);
}, 90_000);
