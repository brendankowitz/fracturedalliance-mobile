/** What this charter's choices have settled in the story of Concord and Wren. Null in place of it means the story the game was first released with. */

/** The pieces of the recorder that can be burned for money or kept as evidence. The three after them are always kept. */
export type Burnable = 1 | 2 | 3 | 4;

export interface Tale {
  readonly kept: readonly Burnable[];
  readonly burned: readonly Burnable[];
  /** How the court was opened to us, once it has been. */
  readonly vex: 'asked' | 'stormed' | null;
  /** How the Elder's rock came to lie beside ours, once it does. */
  readonly elder: 'asked' | 'pushed' | null;
}
export const NEW_TALE: Tale = { kept: [], burned: [], vex: null, elder: null };

/** Whoever pushed both has nobody left to make the call with. */
export const canCall = ({ vex, elder }: Tale): boolean => !(vex === 'stormed' && elder === 'pushed');
