/**
 * What the three say of their own accord in the new story. Wherever anybody can be called under Comms, the harbour is
 * Wren's already.
 */
import { PEOPLE } from '../people';
import { HARBOUR, HARBOUR_KNOWN } from './harbour';

export const TALE_PEOPLE: typeof PEOPLE = { ...PEOPLE, hollum: HARBOUR };
/** The same once we know what he did. */
export const KNOWN_PEOPLE: typeof PEOPLE = { ...PEOPLE, hollum: { ...HARBOUR, says: { ...HARBOUR.says, ...HARBOUR_KNOWN } } };
