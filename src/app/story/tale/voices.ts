/**
 * Where the recorded voices are. Each lies in design/voices under the lasting name of its line, as in `sos-dead.mp3`, and is
 * found by that alone: mono, 44.1 kHz, 64 kbit/s, no silence before the first word, and at most half as long again as
 * `spokenIn` gives its line, because whatever follows by itself waits for it.
 * tests/lint/voices.test.ts looks at them. A line without one is only read.
 */
import type { Step } from '../../../story/tale/court';
import { RECORDINGS, type Recording } from '../../../story/tale/recordings';

const FILES = import.meta.glob<string>('../../../../design/voices/*.mp3', { eager: true, query: '?url', import: 'default' });
export const voiceUrl = (id: string): string | undefined => FILES[`../../../../design/voices/${id}.mp3`];

export const voicesOn = ({ heard }: Pick<Recording, 'heard'>): string[] => heard.flatMap((sound) => ('id' in sound ? [sound.id] : []));
/** Every line that may be heard in these steps, in the order in which it can come. */
export function voicesIn(steps: readonly Step[]): string[] {
  return steps.flatMap((step) => {
    if ('page' in step) return [];
    if ('recording' in step) return voicesOn(RECORDINGS[step.recording]);
    return [...step.voiced ?? [], ...voicesIn((step.replies ?? []).flatMap(({ after }) => after ?? []))];
  });
}
