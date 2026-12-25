/** What the rock is called. It is Anvil until a captain who flew it into Tribunal has to find a name for the next one. */
export const ANVIL = 'Anvil', LONGEST = 12;
/** Set by the game for whoever shows words, because it is the same all through a charter. */
export const rockName = { is: ANVIL };
/**
 * Words that were written for Anvil, for the rock we have. What comes from the map has the real name in it already, and
 * Anvil II must not become Anvil II II. The functions give each name as it is: a $ in a plain text would be an order.
 */
export function called(words: string): string {
  const { is } = rockName, written = is.includes(ANVIL) ? words.replaceAll(is, () => ANVIL) : words;
  return written.replaceAll(ANVIL, () => is);
}
