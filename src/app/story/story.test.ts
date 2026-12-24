import { expect, it } from 'vitest';
import { CONTRACTS, type ContractId } from '@game/contracts';
import { CONTRACT_STORY } from '../../story/contracts';
import { PLATES } from '../../story/plates';
import { toCall } from './call';
import { CONTRACT_CALLS, plateOf } from '.';

it('knows when every call comes in the contracts that can be played, and asks for none that is not written', () => {
  for (const id of Object.keys(CONTRACTS) as ContractId[]) {
    const { opening, mid } = CONTRACT_STORY[id], written = [...opening, ...mid].map((call) => call.id), timed = Object.keys(CONTRACT_CALLS[id].when);
    expect(written).toEqual(expect.arrayContaining(timed));
    if (CONTRACTS[id].ready) expect(timed.sort()).toEqual(written.sort());
  }
});

it('shows the plates that src/story wrote', () => {
  expect([plateOf('1', 'clerk'), plateOf('2', 'clerk')]).toEqual([PLATES[1], PLATES[2]]);
});

it('tells what a reply costs from what it brings', () => {
  const call = toCall({
    id: 'x', who: 'odo', when: '', lines: ['Friend!'],
    replies: [{ text: 'Pay', likely: 'Costs 200 credits.', effects: [{ credits: -200 }, { trust: { who: 'hollum', n: 1 } }], deed: 'truce' }, { text: 'No' }],
  }, { truce: [{ type: 'loan' }] });
  expect(call.replies).toEqual([
    { text: 'Pay', likely: 'Costs 200 credits.', cost: [{ credits: -200 }], then: [{ type: 'effect', rock: 0, effect: { trust: { who: 'hollum', n: 1 } } }, { type: 'loan' }] },
    { text: 'No', then: [] },
  ]);
});
