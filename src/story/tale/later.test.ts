import { describe, expect, it } from 'vitest';
import * as contract3 from './contract-3';
import * as contract4 from './contract-4';
import * as contract5 from './contract-5';
import * as contract6 from './contract-6';
import * as contract7 from './contract-7';
import * as court from './court';
import * as endings from './endings';
import { TALE_FINDS } from './finds';
import { TALE_FORKS } from './forks';
import * as harbour from './harbour';
import * as later from './later';
import * as parting from './parting';
import * as recordings from './recordings';
import { RESCUE_LINES } from './rescue';
import { isFor, type Only, type SoFar, type TaleCall, type TaleTalk } from './types';
import { FINDS } from '../finds';
import { PEOPLE } from '../people';

const EVERYTHING = { contract3, contract4, contract5, contract6, contract7, court, endings, harbour, later, parting, recordings, RESCUE_LINES, TALE_FINDS, TALE_FORKS };
type Thing = Readonly<Record<string, unknown>>;
function* objects(value: unknown, path: string): Generator<readonly [string, Thing]> {
  if (typeof value !== 'object' || value === null) return;
  yield [path, value as Thing];
  for (const [key, inner] of Object.entries(value)) yield* objects(inner, `${path}.${key}`);
}
const ALL = [...objects(EVERYTHING, 'tale')];
/** Everything written, but for the notes to whoever wires it up. */
const TEXTS = ALL.flatMap(([at, object]) => Object.entries(object).flatMap(([key, text]) => (typeof text === 'string' && key !== 'when' ? [[`${at}.${key}`, text] as const] : [])));
const isTalk = (object: Thing): object is Thing & TaleTalk => 'who' in object && Array.isArray(object['lines']);
const TALKS = ALL.flatMap(([at, object]) => (isTalk(object) ? [[at, object] as const] : []));
const STORIES = Object.values(later.LATER);
const callsOf = ({ opening, mid }: (typeof STORIES)[number]): readonly TaleCall[] => [...opening, ...mid];

/** Every charter there can be at its end. */
const WAYS: readonly SoFar[] = ['3a', '3b'].flatMap((three) => ['5a', '5b'].flatMap((five) => (['asked', 'stormed'] as const).flatMap((vex) => (['asked', 'pushed'] as const).flatMap((elder) =>
  [0, 1, 2, 3, 4].flatMap((kept) => [[], ['3-breathing', '3-flour', '3-funeral', '3-soup', 'truce-signed', '5b-gunship']].map((known) => ({ path: [three, '4', five], guest: true, vex, elder, kept, heard: known })))))));
const heard = (all: readonly { readonly only?: Only }[], way: SoFar): number => all.filter(({ only }) => isFor(only, way)).length;

describe('the words of contracts 3 to 7', () => {
  it('fit on a phone', () => {
    for (const [at, text] of TEXTS) expect(text.length, `${at}: ${text}`).toBeLessThanOrEqual(140);
    for (const [at, { lines }] of TALKS) {
      expect(lines.length, at).toBeGreaterThanOrEqual(1);
      expect(lines.length, at).toBeLessThanOrEqual(3);
      expect(lines.join('').length, at).toBeLessThanOrEqual(265);
    }
  });

  it('say "recording" and "evidence", and call Vex, Marlow and the Elder "they"', () => {
    for (const [at, text] of TEXTS) {
      expect(text, at).not.toMatch(/\bplates?\b|publish|unlock/i);
      expect(text, at).not.toMatch(/\b(Vex|Marlow|Magistrate|Elder)\b[^.?!]*\b(he|she|him|her|his|hers)\b/);
    }
  });

  it('call a ship a ship. A boat is something on the sea that Concord had', () => {
    // That night, a wave that froze, and a book from the library.
    for (const [at, text] of TEXTS) if (!at.endsWith('.id') && /\bboats?\b|\b(sank|sunk)\b/i.test(text)) expect(text, at).toMatch(/east door|boat shed|You never did send the boats|I came in from the boats|down|It is about boats/);
  });

  it('give each call its own id and a reply', () => {
    const calls = new Map<string, TaleCall>();
    for (const story of STORIES) {
      const its = callsOf(story);
      expect(new Set(its.map(({ id }) => id)).size, story.id).toBe(its.length);
      for (const call of its) {
        // Both ways of a stage may share a call, and it is the same one.
        expect(calls.get(call.id) ?? call, call.id).toBe(call);
        expect(call.replies.length, call.id).toBeGreaterThan(0);
        calls.set(call.id, call);
      }
    }
  });

  it('name every cost beside the choice that has it', () => {
    const ORES = { greyline: 'greyline', verdite: 'verdite', nightglass: 'nightglass', ember: 'ember' }, NAMES = { kryll: 'Vex', hollum: 'Wren', grund: 'the Elder' };
    for (const [at, object] of ALL) for (const effect of (object['effects'] ?? []) as readonly Thing[]) {
      const likely = String(object['likely']), n = (amount: unknown): string => String(Math.abs(Number(amount)));
      if ('credits' in effect) expect(likely, at).toContain(`${n(effect['credits'])} credits`);
      if ('crates' in effect) { const { ore, n: crates } = effect['crates'] as { ore: keyof typeof ORES; n: number }; expect(likely, at).toContain(`${n(crates)} ${ORES[ore]}`); }
      if ('trust' in effect) { const { who, n: trust } = effect['trust'] as { who: keyof typeof NAMES; n: number }; expect(likely, at).toMatch(trust < 0 ? new RegExp(`1 trust with ${NAMES[who]}`) : new RegExp(`${NAMES[who]} trusts us more`, 'i')); }
    }
  });

  it('never leave anybody with only a choice they cannot pay for, where it cannot be undone', () => {
    for (const call of STORIES.flatMap(callsOf)) if (call.replies.some(({ effects = [] }) => effects.some((effect) => 'credits' in effect && effect.credits < 0))) {
      expect(call.replies.some(({ effects = [], deed }) => deed === undefined && !effects.some((effect) => 'credits' in effect && effect.credits < 0)), call.id).toBe(true);
    }
  });
});

describe('who says what', () => {
  it('keeps Odo quiet while Marlow is on the line, until the court', () => {
    for (const { id, opening, mid } of STORIES.filter((story) => story.id < '6')) for (const call of [...opening, ...mid]) if (call.who === 'marlow') {
      expect(call.odo, `${id}: ${call.id}`).toBeUndefined();
      expect(call.replies.flatMap(({ after = [] }) => after).some(({ who }) => who === 'odo'), call.id).toBe(false);
    }
  });

  it('lets Odo be wrong about Vex, but never the game', () => {
    for (const [at, object] of ALL) if (typeof object['plain'] === 'string') expect(object['plain'], at).not.toMatch(/Vex (did|sank|blew|tried|lied)/);
    // One opinion for each of Vex's demands.
    expect(Object.keys(contract4.ODO_ON_DEMANDS)).toEqual(PEOPLE.kryll.demands.map(({ id }) => id));
  });

  it('does not give Wren away before the court, but for what he says himself', () => {
    const early = [later.LATER['3a'], later.LATER['3b'], later.LATER['4']].flatMap(callsOf);
    for (const { id, who, lines } of early) if (who !== 'wren') expect(lines.join(' '), id).not.toMatch(/Wren (did|held|lied|blocked|forged)/);
  });

  it('stops calling us a friend once we have chosen force', () => {
    const { before, during, after, belt } = endings.TALE_ENDINGS.force;
    expect(JSON.stringify([before, during, after, belt])).not.toContain('my friend');
  });

  it('has something to say in every charter there can be', () => {
    for (const way of WAYS) {
      const name = JSON.stringify(way);
      for (const story of STORIES) if (story.id === '4' || story.id > '5b' || way.path.includes(story.id)) expect(heard(story.won, way), `${story.id} ${name}`).toBeGreaterThan(0);
      expect(heard(contract6.CONTRACT_6.mid.filter(({ id }) => id.startsWith('6-gunship')), way), name).toBe(way.path.includes('5b') && !way.heard.includes('5b-gunship') ? 0 : 1);
      expect(heard(court.COURT, way), name).toBeGreaterThan(8);
      for (const ending of Object.values(endings.TALE_ENDINGS)) expect(heard(ending.during, way), name).toBeGreaterThanOrEqual(4);
    }
  });
});

describe('what the crew find', () => {
  /** A find as the new story tells it. */
  const told = FINDS.map(({ id, lines, choices }) => ({ id, lines: TALE_FINDS[id]?.lines ?? lines, choices: choices.map((choice, n) => ({ ...choice, ...TALE_FINDS[id]?.choices?.[n] })) }));

  it('is told of finds and choices that there are', () => {
    for (const [id, { choices = {} } = {}] of Object.entries(TALE_FINDS)) for (const n of Object.keys(choices)) expect(FINDS.find((find) => find.id === id)?.choices[Number(n)], `${id} ${n}`).toBeDefined();
  });
  it('promises no clue about that night, and says what the papers bring', () => {
    for (const { id, choices } of told) for (const { effects, likely, text } of choices) {
      expect(`${text} ${likely}`, id).not.toMatch(/clue|that night|the last night/);
      if (effects.some((effect) => 'plateHint' in effect)) expect(likely, id).toContain('40 credits');
    }
  });
  it('never has Odo do or think anything, and names Wren wherever the harbour\'s trust changes', () => {
    for (const { id, choices } of told) for (const { effects, likely, text } of choices) {
      expect(`${text} ${likely}`, id).not.toContain('Odo');
      if (effects.some((effect) => 'trust' in effect && effect.trust.who === 'hollum')) expect(likely, id).toContain('Wren');
    }
  });
});

describe('the voices', () => {
  const lines = ALL.flatMap(([at, object]) => (Array.isArray(object['voiced']) ? [[at, object as Thing & Required<Pick<TaleTalk, 'voiced' | 'lines'>> & Pick<TaleTalk, 'look'>] as const] : []));

  it('give each line of a key scene one lasting name', () => {
    const words = new Map<string, string>();
    for (const { heard: sounds } of Object.values(recordings.RECORDINGS)) for (const sound of sounds) if ('id' in sound) { expect(words.has(sound.id), sound.id).toBe(false); words.set(sound.id, sound.text); }
    for (const [at, { voiced, look, lines: shown }] of lines) {
      // What is played on the glass has the names that it has on the recording. Its noises have none.
      const said = look === 'recording' ? shown.filter((line) => !line.startsWith('[')).map((line) => line.slice(1, -1)) : shown;
      expect(voiced.length, at).toBe(said.length);
      voiced.forEach((id, n) => { expect(id, at).toMatch(/^[a-z0-9]+(-[a-z0-9]+)+$/); expect(id.startsWith('rec-'), id).toBe(look === 'recording'); expect(words.get(id) ?? said[n], id).toBe(said[n]); words.set(id, said[n] ?? ''); });
    }
    expect(words.size).toBeGreaterThan(100);
  });

  it('leave no line of the court or the endings without one', () => {
    const scenes = [...court.COURT, ...Object.values(endings.TALE_ENDINGS).flatMap(({ before, during, after, lastCall }) => [...before, ...during, ...after, lastCall])];
    for (const [at, object] of objects(scenes, 'scenes')) if (isTalk(object)) expect(object.voiced, at).toBeDefined();
  });
});
