/** What the advice says of people for a second rock is what the rules would do with them. */
import { describe, expect, it } from 'vitest';
import { addColony, moveTrip, siteOf } from '@game/belt';
import { fits } from '@game/colony';
import { DAY, type Kind } from '@game/content';
import type { ContractId } from '@game/contracts';
import { newGame } from '@game/newGame';
import { newBuilding, newColony, type Colony, type GameState } from '@game/state';
import { apply, step } from '@game/step';
import { advice } from './advice';

/** A colony with so many people, and a second rock with a few mines and more room than people. */
function two(ours: number, theirs: number, contract: ContractId = '3a', seed = 4, nth = 0): { state: GameState; second: Colony } {
  const state = newGame(contract, seed), [anvil] = state.rocks, spot = state.belt.map.filter(({ owner }) => owner === null)[nth];
  if (spot === undefined) throw new Error('No free rock');
  const second = newColony(spot.id, 'us', siteOf(state, spot), theirs, state.nextId);
  Object.assign(spot, { owner: 'us', seen: true });
  addColony(state, second);
  anvil.people = ours;
  state.nextId += 1;
  const build = (kind: Kind): void => {
    const cell = Array.from({ length: 36 }, (_, n) => n).find((n) => fits(state, second, kind, n));
    if (cell === undefined) throw new Error(`No room for ${kind}`);
    second.buildings.push({ ...newBuilding(state.nextId, kind, cell, 180), on: false });
    state.nextId += 1;
  };
  for (const kind of ['solar', 'solar', 'habitat', 'mine', 'mine'] as const) build(kind);
  return { state, second };
}
const move = (state: GameState, to: number): void => { apply(state, { type: 'move', rock: 0, to }); };

describe('more people for a second rock', () => {
  it.each([0, 2])('are to be sent when somebody can be, and are on their way after that, with %i there', (there) => {
    const { state, second } = two(8, there);
    expect(moveTrip(state, 0, second.rock).trouble).toBeNull();
    expect(advice(state, second)).toMatch(/Send (people|more) over, in Scan\.$/);
    move(state, second.rock);
    expect(state.belt.journeys).toHaveLength(1);
    expect(advice(state, second)).toMatch(/ur people are on their way over\.$/);
  });
  it.each([0, 2])('are not asked for where nobody can be spared, with %i there', (there) => {
    const { state, second } = two(2, there);
    expect(moveTrip(state, 0, second.rock).trouble).not.toBeNull();
    expect(advice(state, second)).toMatch(/No other rock of ours can spare anybody yet\.$/);
  });
  it('are not asked for while the room for them is still being built', () => {
    const { state, second } = two(8, 4);
    for (const b of second.buildings) { b.on = b.kind !== 'habitat'; if (b.kind === 'habitat') b.built = 20; }
    expect(moveTrip(state, 0, second.rock).trouble).toBe('No room for more people there');
    expect(advice(state, second)).toBe('Another mine needs more people. There is no room for more people yet.');
  });
  it('cost a toll where somebody holds the way, and then it says how much is missing', () => {
    const all = Array.from({ length: 20 * 5 }, (_, n) => two(8, 2, '6', 1 + Math.floor(n / 5), n % 5)), dear = all.find(({ state, second }) => moveTrip(state, 0, second.rock).credits > 1);
    if (dear === undefined) throw new Error('No way costs anything');
    const { state, second } = dear;
    state.credits = 1;
    expect(moveTrip(state, 0, second.rock).trouble).toMatch(/^Short \d+ cr$/);
    expect(advice(state, second)).toMatch(/Sending people over costs a toll\. Short \d+ cr\.$/);
  });
  it('leave a second rock on no hauler, which lands there for nobody, but do leave if they stay short of air or water', () => {
    const { state, second } = two(4, 30), [anvil] = state.rocks;
    for (const b of second.buildings) b.on = true;
    expect(advice(state, second)).toMatch(/^Not enough (air|water)\. People will leave if this goes on\.$/);
    let left = 0;
    for (let n = 0; n < 40 * DAY && left === 0; n += 1) left = step(state).find((event) => event.type === 'left' && event.rock === second.rock) === undefined ? 0 : state.tick;
    expect(left).toBeGreaterThan(5 * DAY);
    anvil.people = 40;
    expect(advice(state, anvil)).toMatch(/People will leave on the next hauler\.$/);
  });
  it('do not come with the hauler, which only ever lands on the first', () => {
    const { state, second } = two(8, 4);
    for (const b of second.buildings) b.on = true;
    expect(advice(state, second)).toBe('Another mine needs more people. Send more over, in Scan.');
    second.people = 5;
    move(state, second.rock);
    for (const b of second.buildings) b.on = true;
    expect(advice(state, second)).toBe('Another mine needs more people. More of our people are on their way over.');
  });
});
