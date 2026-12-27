/**
 * What the three say of their own accord in the new story. Wherever anybody can be called under Comms, the harbour is
 * Wren's already.
 */
import { PEOPLE } from '../people';
import { HARBOUR } from './harbour';

export const TALE_PEOPLE: typeof PEOPLE = { ...PEOPLE, hollum: HARBOUR };
