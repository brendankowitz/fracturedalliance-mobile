/** The words of the new story, which are fetched while the game loads, and only for whoever plays it. */
import type * as Words from './tale';

let words: typeof Words | null = null;
export async function loadTale(): Promise<void> { words ??= await import('./tale'); }
export function taleWords(): typeof Words {
  if (words === null) throw new Error('The words of the new story have not been loaded');
  return words;
}
