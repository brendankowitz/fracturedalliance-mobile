/** What this charter's choices have settled in the story of Concord and Wren. Null in place of it means the story the game was first released with. */

import { list, one, shape, type Check } from './check';

/** The pieces of the recorder that can be burned for money or kept as evidence. The three after them are always kept. */
export type Burnable = 1 | 2 | 3 | 4;

/** Credits that Helion pays for each one burned, when the next contract begins: nearly a mine, or a habitat and a little over. Nobody needs it. */
export const FURNACE_PAYS = 250;

export interface Tale {
  readonly kept: readonly Burnable[];
  readonly burned: readonly Burnable[];
  /** How the court was opened to us, once it has been. */
  readonly vex: 'asked' | 'stormed' | null;
  /** How the Elder's rock came to lie beside ours, once it does. */
  readonly elder: 'asked' | 'pushed' | null;
}
export const NEW_TALE: Tale = { kept: [], burned: [], vex: null, elder: null };

const isBurnable = one(1, 2, 3, 4), isVex = one(null, 'asked', 'stormed'), isElder = one(null, 'asked', 'pushed');
export const isTale: Check = shape<Tale>({ kept: list(isBurnable), burned: list(isBurnable), vex: isVex, elder: isElder });
/** What is good in a damaged one, so that the story goes on. A recording that is said to be both kept and burned is still there. */
export function mendTale(saved: Record<string, unknown>): Tale {
  const { kept, burned, vex, elder } = saved, those = (value: unknown): readonly Burnable[] => (Array.isArray(value) ? [...new Set(value.filter(isBurnable) as Burnable[])] : []), safe = those(kept);
  return { kept: safe, burned: those(burned).filter((n) => !safe.includes(n)), vex: isVex(vex) ? vex as Tale['vex'] : null, elder: isElder(elder) ? elder as Tale['elder'] : null };
}

/** Whoever pushed both has nobody left to make the call with. */
export const canCall = ({ vex, elder }: Tale): boolean => !(vex === 'stormed' && elder === 'pushed');
