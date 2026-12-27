import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { NEW_TALE } from '@game/tale';
import type { Place } from '@render/Courthouse';
import type { Step } from '../../../story/tale/court';
import type { CueName } from '../../audio/cues';
import { speech } from '../../audio/speech';
import { loadTale, taleWords } from '../told';
import { Reading, sceneFor } from './hall';

beforeAll(loadTale);
const ended: string[] = [];
function begin(steps: readonly Step[]): { reading: Reading; cues: CueName[]; been: Place[] } {
  const cues: CueName[] = [], been: Place[] = [];
  ended.length = 0;
  const reading = new Reading(steps, taleWords().RECORDINGS[5], { cue: (name) => cues.push(name), changed: () => undefined, done: (how) => ended.push(how) });
  reading.show({ draw: (place) => { if (been.at(-1) !== place) been.push(place); } });
  return { reading, cues, been };
}
const wait = (reading: Reading, seconds: number): void => { for (let n = 0; n < seconds * 30; n += 1) reading.update(1 / 30); };
/** Goes through all of it, always with the reply of this number, and gives the names of every line that was said. */
function through(reading: Reading, pick = 0): string[] {
  const said: string[] = [];
  for (let n = 0; n < 60 && reading.step !== undefined; n += 1) {
    said.push(...reading.talk?.voiced ?? []);
    wait(reading, reading.plays ? 40 : 1);
    const { talk } = reading, many = talk?.replies?.length ?? 0;
    if (many > 0) reading.answer(Math.min(pick, many - 1)); else reading.tap();
  }
  return said;
}
const scene = (vex: 'asked' | 'stormed', kept: 0 | 2 | 4 = 0): Step[] => sceneFor(taleWords().COURT, vex, { ...NEW_TALE, kept: ([1, 2, 3, 4] as const).slice(0, kept) }, ['5a']);

afterEach(() => { vi.restoreAllMocks(); speech.goesOn = false; });

describe('the scene in the courthouse', () => {
  it('has every line of it spoken once, and is announced by a small noise only where nobody was recorded', () => {
    const say = vi.spyOn(speech, 'say').mockReturnValue(Promise.resolve(true)), { reading, cues } = begin(scene('asked', 4)), said = through(reading), { voicesOn, RECORDINGS } = taleWords();
    expect(say.mock.calls.flat(2).sort()).toEqual([...said, ...voicesOn(RECORDINGS[5])].sort());
    expect(cues).not.toContain('hail');
    expect(cues).toContain('click');
    vi.restoreAllMocks();
    const silent = begin(scene('asked', 4));
    through(silent.reading);
    expect(silent.cues).toContain('hail');
  });
  it('does not play on while somebody on the recording still speaks, but a tap does', () => {
    const { reading } = begin([{ recording: 5 }]), hears = (): number => reading.heard;
    while (reading.recording.heard[hears() - 1] === undefined || !('id' in (reading.recording.heard[hears() - 1] ?? {}))) wait(reading, 0.1);
    const before = hears();
    speech.goesOn = true;
    wait(reading, 60);
    expect(hears()).toBe(before);
    reading.tap();
    expect(hears()).toBe(before + 1);
  });
  it('has Vex in it only for whoever asked, and an empty court for whoever stormed it', () => {
    const asked = through(begin(scene('asked')).reading), stormed = through(begin(scene('stormed')).reading);
    expect(asked.filter((id) => id.startsWith('storm-'))).toEqual([]);
    expect(stormed.filter((id) => id.startsWith('court-'))).toEqual([]);
    for (const said of [asked, stormed]) { expect(said).toContain('turn-words'); expect(said).toContain('marlow-resigned'); expect(new Set(said).size).toBe(said.length); }
  });
  it('has Marlow and Odo come back only to what was really said', () => {
    const { COURT } = taleWords(), said = (...heard: readonly string[]): string => sceneFor(COURT, 'asked', { ...NEW_TALE, vex: 'asked' }, ['5a'], heard).flatMap((step) => ('voiced' in step ? step.voiced ?? [] : [])).filter((id) => /marlow-(fish|pipes|odo)|turn-(once|quick)/.test(id)).join(' ');
    expect(said()).toBe('turn-quick marlow-odo');
    expect(said('captain-3-breathing')).toBe('turn-quick marlow-pipes');
    expect(said('captain-3-breathing', 'captain-3-flour', 'captain-3-funeral')).toBe('turn-once marlow-fish');
  });
  it('knows how many of the recordings were kept', () => {
    const lines = ([0, 2, 4] as const).map((kept) => through(begin(scene('stormed', kept)).reading).filter((id) => id.startsWith('marlow-kept')));
    expect(lines).toEqual([['marlow-kept-none', 'marlow-kept-sorry'], ['marlow-kept-some', 'marlow-kept-rest'], ['marlow-kept-all', 'marlow-kept-thanks']]);
  });
  it('is over once, when the last page has been turned, whatever was answered', () => {
    for (const pick of [0, 1]) { const { reading } = begin(scene('stormed')); expect(ended).toEqual([]); through(reading, pick); reading.breakOff(); expect(ended).toEqual(['read']); }
  });
  it('takes Odo from the hall to the archive, and lets him sit down', () => {
    const { reading, been } = begin(scene('stormed'));
    through(reading);
    expect(been).toEqual(['middle', 'chair', 'letters', 'copies', 'table', 'seat']);
  });
  it('leaves him outside until he comes in to Vex', () => {
    const { reading } = begin(scene('asked'));
    expect(reading.place).toBe('outside');
    wait(reading, 1);
    reading.answer(0);
    expect(reading.place).toBe('outside');
    wait(reading, 1);
    reading.tap();
    expect(reading.place).toBe('middle');
  });
  it('plays the recording by itself, with a click in it, and does not turn the page before it is over', () => {
    const { reading, cues } = begin([{ recording: 5 }, { page: { title: 'page', lines: ['line'] } }]);
    expect(reading.waits).toBe(false);
    wait(reading, 60);
    expect(reading.heard).toBe(reading.recording.heard.length);
    expect(cues).toContain('click');
    expect(ended).toEqual([]);
    reading.tap();
    expect(reading.step).toHaveProperty('page');
  });
  it('lets whoever reads quickly hear the next line at once', () => {
    const { reading } = begin([{ recording: 5 }]);
    wait(reading, 0.5);
    for (let n = 1; n <= reading.recording.heard.length; n += 1) { reading.tap(); expect(reading.heard).toBe(n); }
    expect(ended).toEqual([]);
    reading.tap();
    expect(ended).toEqual(['read']);
  });
  it('does not take a hasty double tap for two', () => {
    const { reading } = begin(scene('stormed'));
    wait(reading, 1);
    reading.tap();
    const { step } = reading;
    reading.tap();
    expect(reading.step).toBe(step);
  });
  it('has not been read when the game goes elsewhere', () => {
    const { reading } = begin(scene('stormed'));
    reading.breakOff();
    wait(reading, 1);
    reading.tap();
    expect(ended).toEqual(['brokenOff']);
  });
});
