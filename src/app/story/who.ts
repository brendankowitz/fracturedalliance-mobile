/** Who is who, which depends on the story and on how far it has come. */
import type { ContractId } from '@game/contracts';
import type { Rival } from '@game/state';
import type { Tale } from '@game/tale';
import { PEOPLE, type Person } from '../../story/people';
import type { TaleSpeaker as Speaker } from '../../story/tale/types';
import { taleWords } from './told';

/** Where we are in which story. A state and a profile both say so. */
export interface Chapter { readonly tale: Tale | null; readonly contract: ContractId }
/** For the screens that only the old story has. */
export const OLD: Chapter = { tale: null, contract: '7' };
const stage = ({ contract }: Chapter): number => Number.parseInt(contract);
/** Whether the harbour is Wren's. Before that he only answers its calls. */
export const isWrens = (at: Chapter): boolean => at.tale !== null && stage(at) >= 3;
/** Odo lives with us in secret, until the court has heard him. */
export const hides = (at: Chapter): boolean => isWrens(at) && stage(at) <= 5;

interface Named { readonly name: string; readonly from: string }
const SPEAKERS: Readonly<Record<Speaker, Named>> = {
  marlow: { name: 'Marlow', from: 'Helion head office' },
  vex: { name: 'Magistrate Vex', from: 'The Chelk' },
  odo: { name: 'Uncle Odo', from: 'The Hollum' },
  elder: { name: 'The Elder', from: 'The Grund' },
  wren: { name: 'Wren', from: 'The harbour' },
  crew: { name: 'Your crew', from: 'Anvil' },
  helion: { name: 'Helion', from: 'Head office' },
  somebody: { name: 'Somebody', from: 'A long way off' },
};
/** Marlow gives up their post in the fifth contract, and stays. */
const ADVISOR: Named = { name: 'Marlow', from: 'Your advisor' };
/** Nobody employs us any more: Marlow is ours, and everybody knows what Wren did. */
export const isOnOurOwn = (at: Chapter): boolean => at.tale !== null && stage(at) >= 6;
/** In the new story our own people have a badge and a light of their own. Helion's gold is for Helion alone. */
export const isOurs = (who: Speaker, at: Chapter): boolean => at.tale !== null && (who === 'crew' || (who === 'marlow' && isOnOurOwn(at)));
export const speakerOf = (who: Speaker, at: Chapter): Named => (who === 'marlow' && isOurs(who, at) ? ADVISOR : SPEAKERS[who]);

export type Face = 'vex' | 'odo' | 'odo-hiding' | 'elder' | 'wren';
/** Their face, or null for whoever only ever sends a voice. */
export function faceOf(who: Speaker, at: Chapter): Face | null {
  if (who === 'odo') return hides(at) ? 'odo-hiding' : 'odo';
  return who === 'vex' || who === 'elder' || who === 'wren' ? who : null;
}

export const peopleOf = (at: Chapter): Readonly<Record<Rival, Person>> => (at.tale === null ? PEOPLE : isOnOurOwn(at) ? taleWords().KNOWN_PEOPLE : taleWords().TALE_PEOPLE);
/** Who speaks for one of the three. */
export const personOf = (who: Rival, at: Chapter): Named => speakerOf(peopleOf(at)[who].speaker, at);
/** Whoever a rock on the map belongs to, at the start of a sentence. */
export const ownerOf = (who: Rival, at: Chapter): string => (who === 'kryll' ? 'Vex' : personOf(who, at).name);
/** Whose trust goes with a face. Odo has nothing left to trust us with once the harbour is Wren's, and Wren nothing before. */
export function rivalOf(who: Speaker, at: Chapter): Rival | null {
  return who === 'vex' ? 'kryll' : who === 'elder' ? 'grund' : who === (isWrens(at) ? 'wren' : 'odo') ? 'hollum' : null;
}
/** What each is called in the middle of a sentence. */
export const shortOf = (who: Rival, at: Chapter): string => (who === 'kryll' ? 'Vex' : who === 'grund' ? 'the Elder' : isWrens(at) ? 'Wren' : 'Odo');
