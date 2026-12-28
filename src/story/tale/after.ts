/** What is left to say once the new story has ended: on the last screen of the charter, and in the archive. */
import type { TaleEnding } from './endings';

export const AFTER: Readonly<Record<TaleEnding['id'], { readonly name: string; readonly said: string }>> = {
  choice: { name: 'Concord in patches', said: 'You rang, and Wren’s own people opened the doors.' },
  force: { name: 'Concord whole', said: 'You pushed the harbour in. Every rock is yours, and the harbour is dark.' },
};
/** For whoever has seen one of the two. Neither may give the other away. The second is for whoever had no choice left when they got there. */
export const SOMETHING_ELSE = 'There was something else that you could have done at the harbour gate.';
export const ANOTHER_WAY = 'It might have ended another way, long before the harbour gate.';
