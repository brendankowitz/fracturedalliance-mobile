import { wouldCome } from '@game/joining';
import { contractOf, dayOf } from '@game/state';
import type { ContractCalls } from '../call';
import { contract6 as old } from '../contract-6';

/** The way to the Elder. The harbour is on the line first, because it is always the harbour that is helpful. */
export const contract6: ContractCalls = {
  when: {
    '6-first-wren': () => true,
    '6-first-elder': () => true,
    '6-way': () => true,
    '6-first-engines': (s) => dayOf(s) >= (contractOf(s).later?.engine ?? 0),
    '6-rescue': (s) => s.relations.raids.hollum.last !== null && s.tick > s.relations.raids.hollum.last && s.rocks[0].ships.length === 0,
    '6-listen': wouldCome,
    '6-bare': (s, charter) => old.when['6-bare']?.(s, charter) === true,
    '6-hurt': (s, charter) => old.when['6-hurt']?.(s, charter) === true,
  },
};
