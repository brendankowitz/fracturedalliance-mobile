import { useEffect, useRef } from 'react';
import type { Step } from '../../story/tale/court';
import { taleWords } from '../story/told';
import { speech } from './speech';

/** Says what is on the screen, once, and falls silent when it goes. Null says nothing new, and lets whoever speaks finish. */
export function useSpeech(ids: readonly string[] | null): void {
  const said = ids?.join(' ') ?? '', last = useRef('');
  useEffect(() => { if (said !== '' && said !== last.current) { last.current = said; void speech.say(said.split(' ')); } }, [said]);
  useEffect(() => () => { last.current = ''; speech.hush(); }, []);
}
/** Fetches the voices of a scene as it begins. Null while it has not. */
export function useVoicesOf(steps: readonly Step[] | null): void {
  const begun = steps !== null;
  // The scene is the same until it is over, whatever has been said of it by then.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (steps !== null) speech.ready(taleWords().voicesIn(steps)); }, [begun]);
}
