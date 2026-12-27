/** The court at the end of contracts 5a and 5b of the new story, stormed by somebody who has understood it, by somebody who has not, and by somebody who has nothing left. */
import { expect, it } from 'vitest';
import { DAY, TICKS_PER_SECOND } from '@game/content';
import { newGame } from '@game/newGame';
import { PLAIN } from '@game/rules';
import type { GameState } from '@game/state';
import { NEW_TALE } from '@game/tale';
import { admiral, COLONY, SILOS, mason, strategist, type Order } from './captain';
import { besides, play } from './player';
import { amateur, commodore, doodler, storming, surveyor, type Player, type Stormed } from './stormer';

const SEEDS = Array.from({ length: 48 }, (_, n) => n + 1), FIVE: readonly Order[] = Array.from({ length: 5 }, () => ['fighter', ['gun', 'rack']] as const);
/** Everything but the colony and Late Fee is gone when the choice comes. */
function broke(state: GameState): void {
  const [anvil] = state.rocks, silo = anvil.buildings.find(({ kind }) => kind === 'silo');
  state.credits = 0;
  state.fleet.ships = state.fleet.ships.filter(({ name }) => name === 'Late Fee');
  state.barrage.stock = { blast: 0, scatter: 0, burner: 0, breaker: 0, decoy: 0 };
  anvil.buildings = anvil.buildings.filter((b) => b.kind !== 'silo' || b === silo);
}
interface Won extends Stormed { readonly state: GameState; /** From the choice to the last page. */ readonly days: number }
/** Finding the best line at the Annex takes most of the time of such a game, and war.test.ts does it. Here it is flat on this day. */
const FLATTENED = 80;
/** Everybody who got as far as the choice, played for another year at the most. */
function stormed(contract: '5a' | '5b', player: (seed: number) => Player, { ruined = false } = {}): Won[] {
  return SEEDS.flatMap((seed) => {
    const count: Stormed = { from: null, sent: 0, fought: 0, refused: 0 }, rebuild = mason(), before = contract === '5a' ? admiral(FIVE, { after: 9 }) : (now: GameState): void => { rebuild(now); if (now.tick >= FLATTENED * DAY) now.barrage.best = 6; }, storm = storming(player(seed), count);
    const { state } = play(newGame(contract, seed, { ...PLAIN, tale: NEW_TALE }), contract === '5a' ? COLONY : SILOS, 0.5, true, 500 * DAY, besides((now) => {
      if (now.storm.phase === 'shut') { before(now); return; }
      if (ruined && count.from === null) broke(now);
      storm(now);
    }));
    return count.from === null ? [] : [{ ...count, state, days: (state.tick - count.from) / DAY }];
  });
}
const middle = (list: readonly number[]): number => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] ?? NaN;

/** `days` and `sent` are the most that the middle game may take, `air` the least and the most seconds over the court in the middle game. */
it.each([
  ['5a', 'somebody who sends the whole fleet, mended', () => commodore, { days: 35, sent: 2, air: [55, 125] }],
  ['5a', 'somebody who sends whatever flies', () => amateur, { days: 60, sent: 10, air: [55, 180] }],
  ['5a', 'somebody with nothing left', () => amateur, { days: 65, sent: 13, air: [55, 180], ruined: true }],
  ['5b', 'somebody who looks for the best line', () => surveyor(), { days: 25, sent: 3 }],
  ['5b', 'somebody who draws anywhere', (seed: number) => doodler(seed), { days: 55, sent: 5 }],
  ['5b', 'somebody with nothing left', (seed: number) => doodler(seed), { days: 55, sent: 5, ruined: true }],
] as const)('%s is always won by %s', (contract, _, player, most) => {
  const all = stormed(contract, player, { ruined: 'ruined' in most }), of = (get: (one: Won) => number): number => middle(all.map(get));
  expect(all.length).toBeGreaterThanOrEqual(40);
  expect(all.filter(({ state }) => state.result !== 'won' || state.tale?.vex !== 'stormed').map(({ state }) => state.seed)).toEqual([]);
  expect(of(({ days }) => days)).toBeLessThanOrEqual(most.days);
  expect(of(({ sent }) => sent)).toBeLessThanOrEqual(most.sent);
  if (!('air' in most)) return;
  expect(of(({ fought }) => fought / TICKS_PER_SECOND)).toBeGreaterThanOrEqual(most.air[0]);
  expect(of(({ fought }) => fought / TICKS_PER_SECOND)).toBeLessThanOrEqual(most.air[1]);
}, 900_000);

it('5b of the new story brings the choice wherever the old one is won, as early', () => {
  const days = (tale: typeof NEW_TALE | null): (number | null)[] => SEEDS.slice(0, 12).map((seed) => {
    const plan = strategist();
    // The choice is as good as the old victory here: what comes after it is played above.
    const { state } = play(newGame('5b', seed, { ...PLAIN, tale }), SILOS, 0.5, true, 500 * DAY, besides((now) => { if (now.storm.phase === 'shut') plan(now); else now.result = 'won'; }));
    return state.result === 'won' ? state.tick / DAY : null;
  });
  const old = days(null), now = days(NEW_TALE);
  expect(now.map((day) => day !== null)).toEqual(old.map((day) => day !== null));
  now.forEach((day, n) => { expect(Math.abs((day ?? 0) - (old[n] ?? 0))).toBeLessThanOrEqual(2); });
}, 900_000);
