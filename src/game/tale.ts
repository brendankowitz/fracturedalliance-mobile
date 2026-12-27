/** What this charter's choices have settled in the story of Concord and Wren. Null in place of it means the story the game was first released with. */

import { list, one, shape, upTo, type Check } from './check';

/** The pieces of the recorder that can be burned for money or kept as evidence. The three after them are always kept. */
export type Burnable = 1 | 2 | 3 | 4;

/** Credits that Helion pays for each one burned, when the next contract begins: nearly a mine, or a habitat and a little over. Nobody needs it. */
export const FURNACE_PAYS = 250;

/** What comes along of the money that is left at the end of a contract: a fifth, and never more than this. Debts stay behind. */
const SHARE = 5, MOST_BROUGHT = 400;
export const broughtFrom = (credits: number): number => Math.max(0, Math.min(MOST_BROUGHT, Math.floor(credits / SHARE)));

export interface Tale {
  readonly kept: readonly Burnable[];
  readonly burned: readonly Burnable[];
  /** How the court was opened to us, once it has been. */
  readonly vex: 'asked' | 'stormed' | null;
  /** How the Elder's rock came to lie beside ours, once it does. */
  readonly elder: 'asked' | 'pushed' | null;
  /** Credits left over from the contract that was won last. They are there at the start of the next one, and again when that has to be begun again. Not there before the first is won. */
  readonly brings?: number;
}
export const NEW_TALE: Tale = { kept: [], burned: [], vex: null, elder: null };

const isBurnable = one(1, 2, 3, 4), isVex = one(null, 'asked', 'stormed'), isElder = one(null, 'asked', 'pushed'), isBrought = upTo(MOST_BROUGHT);
export const isTale: Check = shape<Tale>({ kept: list(isBurnable), burned: list(isBurnable), vex: isVex, elder: isElder, brings: (value) => value === undefined || isBrought(value) });
/** What is good in a damaged one, so that the story goes on. A recording that is said to be both kept and burned is still there. */
export function mendTale(saved: Record<string, unknown>): Tale {
  const { kept, burned, vex, elder, brings } = saved, those = (value: unknown): readonly Burnable[] => (Array.isArray(value) ? [...new Set(value.filter(isBurnable) as Burnable[])] : []), safe = those(kept);
  return { kept: safe, burned: those(burned).filter((n) => !safe.includes(n)), vex: isVex(vex) ? vex as Tale['vex'] : null, elder: isElder(elder) ? elder as Tale['elder'] : null, ...(isBrought(brings) ? { brings: brings as number } : {}) };
}

/** Whoever pushed both has nobody left to make the call with. */
export const canCall = ({ vex, elder }: Tale): boolean => !(vex === 'stormed' && elder === 'pushed');
