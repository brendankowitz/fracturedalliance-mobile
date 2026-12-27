/** What is left to say once the new story has ended: on the last screen of the charter, and in the archive. */
import type { TaleEnding } from './endings';

export const AFTER: Readonly<Record<TaleEnding['id'], { readonly name: string; readonly said: string }>> = {
  choice: { name: 'Concord in patches', said: 'You rang, and Wren’s own people opened the doors.' },
  force: { name: 'Concord whole', said: 'You pushed the harbour in. Every rock is yours, and every street is dark.' },
};
/** For whoever has seen one of the two. It must not give the other away. */
export const SOMETHING_ELSE = 'There was something else that you could have done at the harbour gate.';
