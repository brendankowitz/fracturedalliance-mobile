import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DAY } from '@game/content';
import type { ContractId } from '@game/contracts';
import { newGame } from '@game/newGame';
import type { GameState } from '@game/state';
import { parseProfile } from '@progress/profile';
import { hashOf, replay, type Recording } from './golden';

const read = (folder: string): readonly (readonly [string, unknown])[] =>
  readdirSync(`tests/balance/${folder}`).map((file) => [file, JSON.parse(readFileSync(`tests/balance/${folder}/${file}`, 'utf8'))]);

/** Plays a recording. Every day has to be the same, up to the one on which a turret first fires, or the second raid comes: turrets reach further since, and that raid is smaller. */
function same(state: GameState, { commands, days, end }: Pick<Recording, 'commands' | 'days' | 'end'>): void {
  let until = Infinity;
  const from = Math.ceil(state.tick / DAY), first = state.tick;
  const played = replay(state, commands, DAY, Infinity, (events) => { if (until === Infinity && (state.raid.sent > 1 || events.some((event) => event.type === 'fired' && event.building !== null))) until = state.tick; });
  const whole = until === Infinity ? days.length : Math.max(0, Math.ceil(until / DAY) - from);
  expect(played.slice(0, whole).findIndex((hash, n) => hash !== days[n])).toBe(-1);
  expect(state.result).not.toBeNull();
  if (whole < days.length) { expect(state.contract).toBe('2'); expect(until).toBeGreaterThan(first); return; }
  expect(played).toHaveLength(days.length);
  expect(state).toMatchObject(end);
}

describe('contract 1 plays as it did when it was released, and contract 2 until its turrets fire or its second raid comes', () => {
  it.each(read('golden') as readonly (readonly [string, Recording])[])('%s', (_, recording) => {
    const state = newGame(String(recording.contract) as ContractId, recording.seed);
    // The released game knew no plans, and let anybody build the twin turret.
    state.plans.owned = ['turret'];
    same(state, recording);
  });

  it('would notice a single credit', () => {
    const state = newGame('1', 26), before = hashOf(state, []);
    state.credits += 1;
    expect(hashOf(state, [])).not.toBe(before);
  });
});

describe('a save from the released game goes on as it would have', () => {
  /** Each was written by the released game in a browser, and then played to its end with the released simulation. */
  type Saved = Pick<Recording, 'commands' | 'days' | 'end'> & { readonly save: unknown };
  const saves = read('saves') as readonly (readonly [string, Saved])[];

  it.each(saves)('%s', (_, { save, commands, days, end }) => {
    const run = parseProfile(JSON.stringify(save))?.run ?? null;
    if (days.length === 0) { expect(run).toBeNull(); return; }
    if (run === null) throw new Error('The contract in the save was lost');
    same(run, { commands, days, end });
  });
});
