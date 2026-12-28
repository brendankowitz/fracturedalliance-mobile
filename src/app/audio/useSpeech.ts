import { useEffect, useRef } from 'react';
import type { Step } from '../../story/tale/court';
import { taleWords } from '../story/told';
import { speech } from './speech';

const leave = (): void => { speech.leave(); };
/** For whoever says something outside a scene: nothing more of it is fetched when they are gone. */
export function useLeaving(): void { useEffect(() => leave, []); }
/** Says what is on the screen, once, and falls silent when it goes, or when what comes next has no voice. Null says nothing new, and lets whoever speaks finish. */
export function useSpeech(ids: readonly string[] | null): void {
  const said = ids?.join(' ') ?? null, last = useRef('');
  useEffect(() => { if (said !== null && said !== last.current) { last.current = said; void speech.say(said === '' ? [] : said.split(' ')); } }, [said]);
  useEffect(() => () => { last.current = ''; speech.hush(); }, []);
}
/** Whoever is looked at says who they are, once. Those who were not heard, because their voice came too late or the sound was asleep, get another try the next time. */
export function useHello(id: string): void {
  const heard = useRef(new Set<string>());
  useEffect(() => { const { current } = heard; void speech.say(current.has(id) ? [] : [id])?.then((was) => { if (was) current.add(id); }); }, [id]);
  useEffect(() => () => { speech.hush(); }, []);
}
/** Fetches the voices of a scene as it begins, and stops when it is left. Null while it has not begun. */
export function useVoicesOf(steps: readonly Step[] | null): void {
  const begun = steps !== null;
  // The scene is the same until it is over, whatever has been said of it by then.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (steps === null) return undefined; speech.ready(taleWords().voicesIn(steps)); return leave; }, [begun]);
}
