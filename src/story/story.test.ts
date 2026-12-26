import { describe, expect, it } from 'vitest';
import * as accusation from './accusation';
import * as captains from './captains';
import * as contracts from './contracts';
import * as copies from './copies';
import * as crises from './crises';
import * as endings from './endings';
import * as finds from './finds';
import * as people from './people';
import * as plates from './plates';
import * as truths from './truths';
import type { Effect, TruthId } from './types';

const { FINDS } = finds, { PEOPLE } = people, { EVIDENCE, WHOLE_NIGHT } = plates, { TRUTHS } = truths;
const EVERYTHING = { accusation, captains, contracts, copies, crises, endings, finds, people, plates, truths };
/** Whatever anybody writes for the new story is checked, also in a file that is not here yet. */
const TALE = import.meta.glob(['./tale/*.ts', '!./tale/*.test.ts'], { eager: true });
const SPEAKERS = ['marlow', 'vex', 'odo', 'elder', 'crew', 'helion'];
/** Each story by itself, because no charter has both. */
const STORIES = [{ story: 'old', all: EVERYTHING, calls: { truths, contracts, people }, speakers: SPEAKERS }, { story: 'new', all: TALE, calls: TALE, speakers: [...SPEAKERS, 'wren', 'somebody'] }];
const ART = ['find-ferry', 'find-playground', 'find-hum', 'find-garden', 'find-vault', 'find-signal', 'find-wreck', 'find-cache', 'find-stranger', 'find-ruin'];
const SUSPECTS: readonly TruthId[] = ['engineer', 'clerk', 'seller', 'vote', 'prospectus', 'family'];
/** How a plate has to refer to each suspect, so that what it says about them can be followed. */
const MENTIONS: Readonly<Record<TruthId, RegExp>> = {
  engineer: /Pell|Marlow/, clerk: /Vex|Magistrate|court/, seller: /Odo|ticket/, vote: /Grund/, prospectus: /Helion|the core/, family: /pilot/i,
};

/** Anything that would say who is speaking. */
const NAMES = /Pell|Marlow|engineer|Vex|Magistrate|Odo|my friend|ticket|Grund|Elder|vote|Helion|the core|pilot|cabin|wheel/i;
/** What each suspect looks like when they are only the false trail. The clipboard is Marlow's, and they mention it. */
const FALSE_TRAIL_SEEN: Readonly<Record<TruthId, RegExp>> = { ...MENTIONS, engineer: /clipboard/ };

/** Whose voice each suspect calls in. The family's is nobody's. */
const VOICES: Readonly<Record<TruthId, readonly string[]>> = { engineer: ['marlow'], clerk: ['vex'], seller: ['odo'], vote: ['elder'], prospectus: ['helion'], family: [] };

/** Every object in the written content, with where it is. */
function* objects(value: unknown, path: string): Generator<readonly [string, Readonly<Record<string, unknown>>]> {
  if (typeof value !== 'object' || value === null) return;
  yield [path, value as Readonly<Record<string, unknown>>];
  for (const [key, inner] of Object.entries(value)) yield* objects(inner, `${path}.${key}`);
}
const texts = (value: unknown, path = ''): (readonly [string, string])[] =>
  [...objects(value, path)].flatMap(([at, object]) => Object.entries(object).flatMap(([key, inner]) => (typeof inner === 'string' ? [[`${at}.${key}`, inner] as const] : [])));
const said = (value: unknown): string => texts(value).map(([, text]) => text).join('\n').toLowerCase();

/** An effect as an amount of one thing, so that a gain is above nought and a cost is below it. */
function weigh(effect: Effect): readonly [string, number] {
  if ('credits' in effect) return ['credits', effect.credits];
  if ('crates' in effect) return [effect.crates.ore, effect.crates.n];
  if ('people' in effect) return ['people', effect.people];
  if ('trust' in effect) return [effect.trust.who, effect.trust.n];
  if ('tank' in effect) return [`${effect.tank} tank`, 1];
  if ('ship' in effect) return [effect.ship, 1];
  if ('scan' in effect) return ['scan', effect.scan];
  if ('hurt' in effect) return ['hurt', -effect.hurt];
  if ('raid' in effect) return ['raid', -effect.raid.ships];
  if ('rich' in effect) return ['rich', effect.rich ? 1 : -1];
  if ('plateHint' in effect) return ['plateHint', 1];
  return ['unlock', 1];
}
/** Roughly what one of each is worth in credits, to notice a choice that is far better than its neighbours. */
const WORTH: Readonly<Record<string, number>> = {
  credits: 1, greyline: 9, ember: 13, verdite: 18, nightglass: 35, people: 30, kryll: 70, hollum: 70, grund: 70,
  'air tank': 60, 'water tank': 60, scout: 80, fighter: 150, bastion: 320, scan: 20, hurt: 90, raid: 40, rich: 300, plateHint: 60, unlock: 40,
};
const worth = (effects: readonly Effect[]): number => effects.map(weigh).reduce((sum, [what, n]) => sum + n * (WORTH[what] ?? NaN), 0);
const spread = (values: readonly number[]): number => Math.max(...values) - Math.min(...values);
/** Words the player must see before paying this cost. */
function owns(effect: Effect, likely: string): boolean {
  const [what, amount] = weigh(effect), n = String(Math.abs(amount));
  if (amount >= 0) return true;
  const word = { credits: 'credits?', people: '(people|person)', hurt: 'buildings? (is|are) damaged', raid: 'raid of' }[what];
  if (what === 'rich') return likely.includes('stop digging double');
  if (what === 'raid') return new RegExp(`raid of ${n}\\b`).test(likely);
  if (word !== undefined) return new RegExp(`\\b${n} ${word}`).test(likely);
  const name = { kryll: 'Vex', hollum: '(Odo|Wren)', grund: 'the Elder' }[what];
  if (name !== undefined) return new RegExp(`\\b${n} trust with [^.]*${name}`).test(likely);
  return likely.includes(`${n} ${what}`);
}

describe('the mystery', () => {
  it('has each truth once, and each suspect as a false trail once', () => {
    expect(TRUTHS.map((t) => t.id)).toEqual(SUSPECTS);
    expect(TRUTHS.map((t) => t.falseTrail.suspect).sort()).toEqual([...SUSPECTS].sort());
  });

  it.each(TRUTHS)('clears two wrong suspects on plate 5 and two more on plate 6: $id', (truth) => {
    const cleared = ([5, 6] as const).flatMap((n) => EVIDENCE[truth.id][n].clears.map((c) => c.suspect));
    expect(new Set(cleared).size).toBe(4);
    expect(cleared).not.toContain(truth.id);
    expect(SUSPECTS.filter((s) => !cleared.includes(s)).sort()).toEqual([truth.id, truth.falseTrail.suspect].sort());
  });

  it.each(TRUTHS)('says on the plate itself why each is cleared: $id', (truth) => {
    for (const n of [5, 6] as const) for (const { suspect } of EVIDENCE[truth.id][n].clears) expect(EVIDENCE[truth.id][n].lines.join('\n')).toMatch(MENTIONS[suspect]);
  });

  it.each(TRUTHS)('can be solved by listening, and only by listening: $id', (truth) => {
    // What a careful player knows: who is left, the odd habit each of them has, and the two plates.
    const both = [EVIDENCE[truth.id][5], EVIDENCE[truth.id][6]], cleared = both.flatMap((p) => p.clears.map((c) => c.suspect));
    const habits = [{ suspect: truth.id, ...truth.tell }, truth.falseTrail];
    for (const habit of habits) expect(habit.calls.filter((c) => said(c.lines).includes(habit.phrase.toLowerCase())).length).toBeGreaterThanOrEqual(2);
    const lines = both.flatMap((p) => p.lines);
    const accused = SUSPECTS.filter((s) => !cleared.includes(s))
      .filter((s) => habits.some((h) => h.suspect === s && said(lines).includes(h.phrase.toLowerCase())));
    expect(accused).toEqual([truth.id]);
    // The voice with the habit is never named, by the line or by the words underneath.
    for (const line of lines) if (line.toLowerCase().includes(truth.tell.phrase.toLowerCase())) expect(line).not.toMatch(NAMES);
    for (const plate of both) {
      expect(said(plate.after)).not.toContain(truth.tell.phrase.toLowerCase());
      // Somebody who goes only by who the plates talk about has not been told which of the two it is.
      if (MENTIONS[truth.id].test(plate.after)) expect(plate.after).toMatch(MENTIONS[truth.falseTrail.suspect]);
    }
    // And the false trail has been seen doing something, or nobody would follow it.
    expect(lines.some((line) => FALSE_TRAIL_SEEN[truth.falseTrail.suspect].test(line))).toBe(true);
  });

  it.each(TRUTHS)('gives the habit to the culprit\'s own voice, and never to the false trail: $id', (truth) => {
    const owners = VOICES[truth.id], suspected = VOICES[truth.falseTrail.suspect];
    for (const call of truth.tell.calls) {
      if (!said(call.lines).includes(truth.tell.phrase.toLowerCase())) continue;
      if (truth.falseTrail.suspect === 'prospectus') expect(['helion', 'marlow'], call.id).not.toContain(call.who);
      expect(suspected, call.id).not.toContain(call.who);
      // A parent cannot call, so whoever says it has to say that it was somebody else's.
      if (owners.length > 0) expect(owners, call.id).toContain(call.who);
      else expect(call.lines.join(' '), call.id).toMatch(/used to say/);
    }
  });

  it('never says a habit on the wrong plate, or on plates 1 to 4', () => {
    for (const truth of TRUTHS) {
      for (const other of TRUTHS) if (other.id !== truth.id) expect(said(EVIDENCE[other.id])).not.toContain(truth.tell.phrase.toLowerCase());
      for (const phrase of [truth.tell.phrase, truth.falseTrail.phrase]) if (phrase !== 'lovely') expect(said(plates.PLATES)).not.toContain(phrase.toLowerCase());
    }
  });

  it('keeps each habit to its own calls, and out of the hints', () => {
    for (const { tell, falseTrail, hints } of TRUTHS) {
      expect(said(tell.calls)).not.toContain(falseTrail.phrase.toLowerCase());
      if (tell.phrase !== 'lovely') expect(said(falseTrail.calls)).not.toContain(tell.phrase.toLowerCase());
      for (const phrase of [tell.phrase, falseTrail.phrase]) expect(said(hints)).not.toContain(phrase.toLowerCase());
    }
  });

  it('keeps every habit out of what is said in all charters, except "lovely"', () => {
    const always = said({ finds, people, contracts, copies, captains, crises });
    for (const truth of TRUTHS) for (const phrase of [truth.tell.phrase, truth.falseTrail.phrase]) if (phrase !== 'lovely') expect(always).not.toContain(phrase.toLowerCase());
  });

  it('explains every false trail in the end', () => {
    for (const truth of TRUTHS) expect(said([WHOLE_NIGHT[truth.id], truth.reveal])).toContain(truth.falseTrail.phrase.toLowerCase());
  });

  it('has a whole night, hints, a confession and an accusation for each', () => {
    for (const truth of TRUTHS) {
      expect(WHOLE_NIGHT[truth.id].lines.length).toBeGreaterThanOrEqual(6);
      expect(said(WHOLE_NIGHT[truth.id])).toContain('kettle');
      expect(new Set(truth.hints).size).toBe(4);
      expect(truth.reveal.length).toBeGreaterThan(0);
      expect(accusation.ACCUSATIONS[truth.id].wrong.length).toBeGreaterThan(0);
    }
    expect(new Set(TRUTHS.map((t) => t.tribunal.effect)).size).toBe(6);
  });
});

describe('finds', () => {
  const byId = new Map(FINDS.map((f) => [f.id, f]));

  it('has at least 40 that can turn up by themselves, using all ten pictures', () => {
    expect(byId.size).toBe(FINDS.length);
    expect(FINDS.filter((f) => f.startable).length).toBeGreaterThanOrEqual(40);
    expect([...new Set(FINDS.map((f) => f.art))].sort()).toEqual([...ART].sort());
  });

  it('follows every chain to an end, with no missing step and no loop', () => {
    const reached = new Set<string>();
    const follow = (id: string, before: readonly string[]): void => {
      expect(before).not.toContain(id);
      const find = byId.get(id);
      if (find === undefined) throw new Error(`${before.at(-1) ?? 'start'} leads to ${id}, which does not exist`);
      reached.add(id);
      expect(find.choices.length).toBeGreaterThanOrEqual(2);
      if (before.length > 0) expect(find.startable).toBe(false);
      for (const { next } of find.choices) if (next !== undefined) {
        expect(next.days).toBeGreaterThan(0);
        if (find.quick) expect(byId.get(next.find)?.quick).toBe(true);
        follow(next.find, [...before, id]);
      }
    };
    for (const find of FINDS) if (find.startable) follow(find.id, []);
    expect(FINDS.filter((f) => !reached.has(f.id))).toEqual([]);
  });

  it('gives no hints about the truth in a quick game, which has none', () => {
    for (const find of FINDS) if (find.quick) for (const choice of find.choices) expect(choice.effects.some((e) => 'plateHint' in e)).toBe(false);
  });

  it('never offers a choice that is better than another in every way', () => {
    for (const find of FINDS) {
      const amounts = find.choices.map((choice) => {
        const total = new Map<string, number>(choice.next === undefined ? [] : [[choice.next.find, 1]]);
        for (const effect of choice.effects) { const [what, n] = weigh(effect); total.set(what, (total.get(what) ?? 0) + n); }
        return total;
      });
      for (const [i, a] of amounts.entries()) for (const [j, b] of amounts.entries()) {
        if (i === j) continue;
        const worse = [...new Set([...a.keys(), ...b.keys()])].some((k) => (a.get(k) ?? 0) < (b.get(k) ?? 0));
        expect(worse, `${find.id}: "${find.choices[i]?.text ?? ''}" beats "${find.choices[j]?.text ?? ''}"`).toBe(true);
      }
    }
  });
});

describe('choices', () => {
  it('are never far better than each other, counted in credits', () => {
    const value = (choice: finds.Choice): number => {
      const later = FINDS.find((f) => f.id === choice.next?.find);
      return worth(choice.effects) + (later === undefined ? 0 : Math.max(...later.choices.map(value)));
    };
    for (const find of FINDS) expect(spread(find.choices.map(value)), find.id).toBeLessThanOrEqual(130);
    for (const { opening, mid } of Object.values(contracts.CONTRACT_STORY)) for (const call of [...opening, ...mid]) {
      if (call.replies.some((r) => r.deed !== undefined)) continue;
      expect(spread(call.replies.map((r) => worth(r.effects ?? []))), call.id).toBeLessThanOrEqual(130);
    }
  });

  it.each(STORIES)('say so when a load may not fit in the store, and how long double digging lasts, in the $story story', ({ all }) => {
    for (const [at, object] of objects(all, 'story')) if (Array.isArray(object['effects'])) for (const effect of object['effects'] as readonly Effect[]) {
      if ('crates' in effect && effect.crates.n >= 8) expect(object['likely'], at).toContain('if there is room');
      if ('rich' in effect && effect.rich) expect(object['likely'], at).toContain('40 days');
    }
  });

  it('bring only hired raiders from a find', () => {
    for (const find of FINDS) for (const { effects } of find.choices) for (const effect of effects) if ('raid' in effect) expect(effect.raid.who, find.id).toBe('hollum');
  });
});

describe('people', () => {
  it('has at least three ways to say everything', () => {
    for (const person of Object.values(PEOPLE)) {
      for (const [situation, variants] of Object.entries(person.says)) {
        expect(variants.length, situation).toBeGreaterThanOrEqual(3);
        expect(new Set(variants.map((v) => v.join())).size).toBe(variants.length);
      }
      expect(person.demands.length).toBeGreaterThanOrEqual(3);
    }
  });

  it('has Vex order nothing but greyline', () => {
    expect(said(PEOPLE.kryll.says.orderOffer)).not.toContain('{ore}');
    for (const offer of PEOPLE.kryll.says.orderOffer) expect(said(offer)).toContain('greyline');
  });

  it('makes each demand from Vex cost more than the last, and moves trust by one', () => {
    const price = { greyline: 9, credits: 1, hurt: 90 } as const;
    const costs = PEOPLE.kryll.demands.map((d) => (d.meet.effects ?? []).map(weigh).reduce((sum, [what, n]) => sum - (what in price ? price[what as keyof typeof price] * n : 0), 0));
    expect(costs.length).toBeGreaterThanOrEqual(6);
    expect(costs).toEqual([...costs].sort((a, b) => a - b));
    expect(new Set(costs).size).toBe(costs.length);
    for (const [who, person] of Object.entries(PEOPLE)) for (const demand of person.demands) {
      expect(demand.meet.effects).toContainEqual({ trust: { who, n: 1 } });
      expect(demand.refuse.effects).toContainEqual({ trust: { who, n: -1 } });
    }
  });
});

describe.each(STORIES)('everything written for the $story story', ({ all, calls: ringing, speakers }) => {
  it('fits on a phone', () => {
    for (const [at, text] of texts(all, 'story')) expect(text.length, `${at}: ${text}`).toBeLessThanOrEqual(140);
    for (const [at, object] of objects(all, 'story')) if ('who' in object && Array.isArray(object['lines'])) {
      expect(object['lines'].length, at).toBeGreaterThanOrEqual(1);
      expect(object['lines'].length, at).toBeLessThanOrEqual(3);
    }
  });

  it('is said only by people we have', () => {
    for (const [at, object] of objects(all, 'story')) {
      if ('lines' in object && 'who' in object) expect(speakers, at).toContain(object['who']);
      if ('speaker' in object) expect(speakers, at).toContain(object['speaker']);
    }
  });

  it('gives every call and demand its own id, and every call a reply', () => {
    // A table names again what has a file of its own, and the new story hands on old calls until its own are wired up.
    const old = new Set(ringing === TALE ? [...objects(EVERYTHING, 'old')].map(([, object]) => object) : []);
    const calls = [...new Set([...objects(ringing, 'story')].map(([, object]) => object))].filter((object) => 'lines' in object && 'id' in object && !old.has(object));
    expect(calls.length).toBeGreaterThan(80);
    expect(new Set(calls.map((c) => c['id'])).size).toBe(calls.length);
    for (const call of calls) if ('when' in call) expect(call['replies'], String(call['id'])).not.toHaveLength(0);
  });

  it('names every cost before it is paid', () => {
    for (const [at, object] of objects(all, 'story')) for (const key of ['effects', 'cost']) {
      if (!Array.isArray(object[key])) continue;
      const likely = typeof object['likely'] === 'string' ? object['likely'] : '';
      for (const effect of object[key] as readonly Effect[]) expect(owns(effect, likely), `${at}: "${likely}" hides ${JSON.stringify(effect)}`).toBe(true);
    }
  });

  it('never says "publish" or "unlock"', () => {
    for (const [at, text] of texts(all, 'story')) expect(text, at).not.toMatch(/publish|unlock/i);
  });
});
