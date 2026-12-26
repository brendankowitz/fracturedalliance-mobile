/**
 * What the three say of their own accord in the new story. Wherever anybody can be called under Comms, the harbour is
 * Wren's already. The words are still the old ones, until his own are written.
 */
import { PEOPLE } from '../people';

export const TALE_PEOPLE: typeof PEOPLE = { ...PEOPLE, hollum: { ...PEOPLE.hollum, speaker: 'wren' } };
