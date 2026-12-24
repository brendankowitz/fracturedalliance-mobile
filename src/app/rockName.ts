/** What the rock is called. It is Anvil until a captain who flew it into Tribunal has to find a name for the next one. */
export const ANVIL = 'Anvil', LONGEST = 12;
/** Set by the game for whoever shows words, because it is the same all through a charter. */
export const rockName = { is: ANVIL };
/** Words that were written for Anvil, for the rock we have. */
export const called = (words: string): string => words.replaceAll(ANVIL, rockName.is);
