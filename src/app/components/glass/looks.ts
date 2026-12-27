/** Everybody who can be on the glass, and how they look there. To change a caller, change a line here. */
import type { FigureId } from '@render/figures';
import type { Own } from '../../audio/cues';
import type { GlassLook } from '../../story';
import type { TaleSpeaker as Speaker } from '../../../story/tale/types';
import { faceOf, isOurs, type Chapter } from '../../story/who';

export interface Look {
  readonly name: string;
  readonly from: string;
  /** The light at the edge of the pane, and of everything written on it. */
  readonly light: string;
  /** A person stands in front of the wall that `room` names in glass.css. The others have a picture of their own. */
  readonly shows: 'person' | 'voice' | 'news' | 'wreck' | 'recording';
  readonly face?: FigureId;
  /** The badge in the middle of a voice that has one. The others have the sign they rang with. */
  readonly badge?: 'glass-badge' | 'glass-ours';
  readonly room?: string;
  /** What is heard when they begin to speak. The others are strangers, or machines. */
  readonly own?: Own;
}

export const LOOKS: Readonly<Record<GlassLook, Look>> = {
  vex: { name: 'Magistrate Vex', from: 'The Chelk', light: '#e8264a', shows: 'person', face: 'kryll', room: 'court', own: 'ownVex' },
  odo: { name: 'Uncle Odo', from: 'The Hollum', light: '#ffb347', shows: 'person', face: 'motkaj', room: 'galley', own: 'ownOdo' },
  hiding: { name: 'Uncle Odo', from: 'In your store room', light: '#ffb347', shows: 'person', face: 'odo_blanket', room: 'store', own: 'ownOdo' },
  elder: { name: 'The Elder', from: 'The Grund', light: '#8fa8ff', shows: 'person', face: 'brakkat', room: 'halls', own: 'ownElder' },
  wren: { name: 'Wren', from: 'The harbour', light: '#6fe3b4', shows: 'person', face: 'wren', room: 'harbour', own: 'ownWren' },
  marlow: { name: 'Marlow', from: 'Helion head office', light: '#ffd98a', shows: 'voice', badge: 'glass-badge', own: 'ownMarlow' },
  // Helion's badge has gone back to Helion, and this one is ours.
  advisor: { name: 'Marlow', from: 'Your advisor', light: '#35d4f5', shows: 'voice', badge: 'glass-ours', own: 'ownMarlow' },
  helion: { name: 'Helion', from: 'Head office', light: '#ffd98a', shows: 'voice', badge: 'glass-badge' },
  crew: { name: 'Your crew', from: 'Anvil', light: '#35d4f5', shows: 'voice', badge: 'glass-ours', own: 'ownCrew' },
  news: { name: 'Belt News', from: 'To everybody', light: '#a8dcf0', shows: 'news' },
  sos: { name: 'SOS', from: 'The old rescue channel', light: '#ff7a2e', shows: 'wreck', face: 'odo_blanket', room: 'wreck' },
  recording: { name: 'Engine desk', from: 'The last night', light: '#ffb347', shows: 'recording' },
  // Nobody here has heard this voice before.
  somebody: { name: 'Somebody', from: 'A long way off', light: '#dfe8ff', shows: 'voice' },
};

const BY_SPEAKER: Readonly<Record<Speaker, GlassLook>> = { vex: 'vex', odo: 'odo', elder: 'elder', wren: 'wren', marlow: 'marlow', helion: 'helion', crew: 'crew', somebody: 'somebody' };
/** A call may say how it looks. Otherwise it is whoever speaks, as they are by now. */
export function lookFor({ who, look }: { readonly who: Speaker; readonly look?: GlassLook }, at: Chapter): GlassLook {
  if (look !== undefined) return look;
  if (faceOf(who, at) === 'odo-hiding') return 'hiding';
  return who === 'marlow' && isOurs(who, at) ? 'advisor' : BY_SPEAKER[who];
}
