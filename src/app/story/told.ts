/** The words of the new story, which are fetched when something first needs them, and not for the title. */
import type * as Words from './tale';

/** What the captains say as one of them is chosen, which is before there is a story. */
const PICKS = import.meta.glob<string>('../../../design/voices/pick-*.mp3', { eager: true, query: '?url', import: 'default' });

let words: typeof Words | null = null;
export async function loadTale(): Promise<void> { words ??= await import('./tale'); }
export const isTold = (): boolean => words !== null;
export function taleWords(): typeof Words {
  if (words === null) throw new Error('The words of the new story have not been loaded');
  return words;
}
/** Where the recorded voice of a line is, if there is one. Without the words there are no other voices, and nothing stops for that. */
export const voiceUrl = (id: string): string | undefined => PICKS[`../../../design/voices/${id}.mp3`] ?? words?.voiceUrl(id);
