/**
 * What is said in the courthouse, once its door is open. Every line has a lasting name, by which its recorded voice will
 * be found. Stand-ins: until the words are here, each line shows its name.
 */
import type { Speaker } from '../types';

interface Only { readonly vex?: 'asked' | 'stormed'; /** How many of the first four recordings are still there, from and to. */ readonly kept?: readonly [number, number] }
export interface HallTalk {
  readonly who: Speaker | 'somebody';
  readonly lines: readonly string[];
  readonly voiced?: readonly string[];
  /** What can be seen. */
  readonly plain?: string;
  readonly only?: Only;
}
export type HallStep =
  | (HallTalk & { readonly replies?: readonly { readonly text: string; readonly after?: readonly HallTalk[] }[] })
  | { readonly recording: 5 | 6 | 7; readonly only?: Only }
  | { readonly page: { readonly title: string; readonly lines: readonly string[] }; readonly only?: Only };
/** What can be heard on a recording: a voice, or in brackets a noise. */
export interface HallRecording { readonly title: string; readonly from: string; readonly heard: readonly ({ readonly id: string; readonly text: string } | { readonly noise: string })[]; readonly after: string }

const say = (who: Speaker, ...ids: readonly string[]): HallTalk => ({ who, lines: ids, voiced: ids });
const ASKED = { only: { vex: 'asked' } } as const, STORMED = { only: { vex: 'stormed' } } as const;

export const HALL: readonly HallStep[] = [
  { ...ASKED, ...say('vex', 'court-paper', 'court-mine'), replies: [{ text: 'court-copy?', after: [{ ...ASKED, ...say('vex', 'court-copy', 'court-no-copy') }] }, { text: 'court-everybody?', after: [{ ...ASKED, ...say('vex', 'court-everybody', 'court-none') }] }] },
  { ...ASKED, plain: '(The door opens.)', ...say('odo', 'court-sank') },
  { ...ASKED, ...say('vex', 'court-stamp', 'court-neutral'), replies: [{ text: 'court-neutral!' }] },
  { ...STORMED, plain: '(The court is empty.)', ...say('odo', 'storm-tidy') },
  { ...STORMED, ...say('odo', 'storm-chair') },
  { ...STORMED, ...say('odo', 'storm-letters', 'storm-gap') },
  { ...STORMED, ...say('odo', 'storm-copies', 'storm-mine'), replies: [{ text: 'storm-mine!' }] },
  { recording: 5 },
  { page: { title: '(The record)', lines: ['(Engine desk)', '(Lower halls)', '(Answer given)'] } },
  { ...ASKED, ...say('vex', 'court-signature'), replies: [{ text: 'court-signature!', after: [{ ...ASKED, ...say('vex', 'court-no', 'court-thanks') }] }] },
  say('odo', 'turn-words', 'turn-wreck', 'turn-once'),
  { plain: '(Odo sits down.)', ...say('odo', 'turn-twenty', 'turn-good-lad'), replies: [{ text: 'turn-asked?', after: [say('odo', 'turn-asked')] }, { text: 'turn-funeral?', after: [say('odo', 'turn-funeral')] }] },
  { ...STORMED, ...say('odo', 'storm-sure', 'storm-innocent') },
  { ...say('marlow', 'marlow-listening', 'marlow-client'), replies: [{ text: 'marlow-wren?', after: [say('marlow', 'marlow-wren')] }] },
  { only: { kept: [4, 4] }, ...say('marlow', 'marlow-kept-all', 'marlow-kept-thanks') },
  { only: { kept: [1, 3] }, ...say('marlow', 'marlow-kept-some', 'marlow-kept-rest') },
  { only: { kept: [0, 0] }, ...say('marlow', 'marlow-kept-none', 'marlow-kept-sorry') },
  { ...say('marlow', 'marlow-resigned', 'marlow-books'), replies: [{ text: 'marlow-books!' }] },
  say('marlow', 'marlow-fish'),
  { ...say('odo', 'odo-fish'), replies: [{ text: 'odo-fish!' }] },
];
export const HALL_RECORDING: HallRecording = { title: '(Recording five)', from: '(The engine desk)', heard: [{ id: 'rec-5-through', text: 'rec-5-through' }, { noise: 'A click.' }, { id: 'rec-5-hello', text: 'rec-5-hello' }, { noise: 'The line stays open.' }], after: '(What it means)' };
