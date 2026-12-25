/** The end of a charter: who is named, how it ends, and what the next charter still knows of it. */
import { describe, expect, it } from 'vitest';
import type { EndingId } from '../story/endings';
import { atPeace, RIVALS } from '@game/relations';
import { deal, mustName, name, newCharter, newProfile, parseProfile, settle, type Profile } from './profile';

const seventh: Profile = { ...newProfile(3), truth: 'clerk', captain: 'smuggler', contract: '7', path: ['1', '2', '3a', '4', '5a', '6'], plates: [1, 2, 3, 4, 5, 6], flown: true, trust: { kryll: 3, hollum: 3, grund: 1 } };
const ended = (how: EndingId, from: Profile = seventh): Profile => { const run = deal(from); run.court.phase = how; run.result = 'won'; return settle(from, run); };

describe('naming somebody', () => {
  it('is asked once, before the last contract', () => {
    expect(mustName({ ...seventh, contract: '6' })).toBe(false);
    expect(mustName(seventh)).toBe(true);
    const named = name(seventh, 'clerk');
    expect(mustName(named)).toBe(false);
    expect(name(named, 'seller')).toBe(named);
  });
  it('costs trust or money only when it was not them, and nothing for whoever keeps quiet', () => {
    const quiet = deal(name(seventh, 'nobody')), right = deal(name(seventh, 'clerk')), wrong = deal(name(seventh, 'seller')), marlow = deal(name(seventh, 'engineer'));
    expect([quiet, right].map(({ relations: { trust }, credits }) => ({ trust, credits }))).toEqual([{ trust: quiet.relations.trust, credits: quiet.credits }, { trust: quiet.relations.trust, credits: quiet.credits }]);
    expect(wrong.relations.trust.hollum).toBe(quiet.relations.trust.hollum - 2);
    expect(marlow.credits).toBe(quiet.credits - 200);
    expect([quiet, right, wrong, marlow].map(({ court }) => court.named)).toEqual([false, true, false, false]);
  });
  it('and every ending is open however that went', () => {
    for (const who of ['clerk', 'seller', 'nobody'] as const) for (const how of ['ram', 'tell', 'sell'] as const) expect(ended(how, name(seventh, who)).ending, `${who} ${how}`).toBe(how);
  });
});

describe('an ending', () => {
  it('is kept for good with its truth, and counted once', () => {
    const once = ended('tell'), twice = ended('tell', { ...seventh, endings: once.endings, truthsSeen: once.truthsSeen });
    expect(once).toMatchObject({ ending: 'tell', endings: [{ truth: 'clerk', ending: 'tell' }], truthsSeen: ['clerk'] });
    expect(twice.endings).toHaveLength(1);
    expect(parseProfile(JSON.stringify(once))).toEqual(once);
  });
  it('is what the next charter begins with, and is over with it', () => {
    const next = newCharter({ ...ended('ram'), rock: 'Teapot' }, 9, 'union');
    expect(next).toMatchObject({ ending: null, before: 'ram', named: null, rock: 'Teapot' });
    const state = deal(next);
    expect(state.court.before).toBe('ram');
    expect(state.belt.map[0]?.name ?? 'Teapot').toBe('Teapot');
  });
  const flown = { kryll: 1, hollum: 2, grund: 2 };
  it.each([['when it starts there', ['1', '2', '3b'], null, 0], ['when it was lost once after that', ['1', '2', '3b'], null, 1], ['by way of Unclaimed', ['1', '2', '3a'], flown, 3]] as const)('brings truces after everybody was told, and distrust after it was sold, to the first contract with Comms: %s', (_, path, trust, attempts) => {
    const at4 = (before: EndingId | null): Profile => ({ ...newProfile(9), captain: 'union', contract: '4', path, trust, attempts, flown: true, before }), usual = deal(at4(null)), told = deal(at4('tell')), sold = deal(at4('sell'));
    expect(RIVALS.map((who) => atPeace(told, who))).toEqual([true, true, true]);
    for (const who of RIVALS) expect(sold.relations.trust[who]).toBe(Math.max(0, usual.relations.trust[who] - 1));
  });
  it('does so once, and not again in the contracts after that', () => {
    const later = deal({ ...newProfile(9), captain: 'union', contract: '4', path: ['1', '2', '3b'], trust: flown, attempts: 3, flown: true, before: 'tell' });
    expect(RIVALS.some((who) => atPeace(later, who))).toBe(false);
  });
  it('brings money to the first contract after it was sold', () => {
    const first = (before: EndingId | null): number => deal({ ...newProfile(9), captain: 'union', flown: true, before }).credits;
    expect(first('sell')).toBe(first(null) + 400);
  });
  it('brings it again each time that contract is lost, and nowhere after it is won, wherever the charter starts', () => {
    const from = (ahead: boolean, before: EndingId | null): Profile => ({ ...newCharter({ ...seventh, ending: before }, 9, 'union', ahead), flown: true });
    const over = (profile: Profile, result: 'won' | 'lost'): Profile => { const run = deal(profile); run.result = result; return settle(profile, run); };
    /** What there is to start with after all this, more than after a charter that ended in no way at all. */
    const more = (ahead: boolean, ...past: readonly ('won' | 'lost')[]): number => {
      const [sold, usual] = (['sell', null] as const).map((before) => deal(past.reduce(over, from(ahead, before))).credits);
      return (sold ?? 0) - (usual ?? 0);
    };
    for (const ahead of [false, true]) {
      expect([more(ahead), more(ahead, 'lost'), more(ahead, 'lost', 'lost')], String(ahead)).toEqual([400, 400, 400]);
      expect([more(ahead, 'won'), more(ahead, 'lost', 'won'), more(ahead, 'won', 'lost')], String(ahead)).toEqual([0, 0, 0]);
    }
    // Whoever flew all the way to contract 4 got theirs at the first one.
    const there: Profile = { ...from(false, 'sell'), contract: '4', path: ['1', '2', '3b'], attempts: 3, trust: flown };
    expect(deal(there).credits).toBe(deal({ ...there, before: null }).credits);
  });
  it.each(['ram', 'tell', 'sell'] as const)('is nowhere in the save until it is over, so the contract can be begun again in the middle of it: %s', (how) => {
    const run = deal(seventh);
    Object.assign(run.court, { phase: how, since: run.tick });
    const kept = parseProfile(JSON.stringify({ ...seventh, run }));
    expect(kept).toMatchObject({ ending: null, endings: [], truthsSeen: [], run: { court: { phase: how } } });
    expect(kept === null ? null : deal({ ...kept, run: null })).toEqual(deal(seventh));
  });
  it('opens a save from before there were any', () => {
    const old = Object.entries(seventh).filter(([key]) => !['named', 'ending', 'before', 'rock'].includes(key));
    expect(parseProfile(JSON.stringify(Object.fromEntries(old)))).toMatchObject({ named: null, ending: null, before: null, rock: 'Anvil' });
  });
});
