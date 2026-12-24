import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DAY } from '@game/content';
import type { ContractId } from '@game/contracts';
import { newGame } from '@game/newGame';
import { parseProfile } from '@progress/profile';
import { hashOf, replay, type Recording } from './golden';

const read = (folder: string): readonly (readonly [string, unknown])[] =>
  readdirSync(`tests/balance/${folder}`).map((file) => [file, JSON.parse(readFileSync(`tests/balance/${folder}/${file}`, 'utf8'))]);

/** Which day went differently first, because every day after it will too. */
function same(played: readonly string[], recorded: readonly string[]): void {
  expect(played.findIndex((hash, n) => hash !== recorded[n])).toBe(-1);
  expect(played).toHaveLength(recorded.length);
}

describe('contracts 1 and 2 play as they did when they were released', () => {
  it.each(read('golden') as readonly (readonly [string, Recording])[])('%s', (_, recording) => {
    const state = newGame(String(recording.contract) as ContractId, recording.seed);
    same(replay(state, recording.commands, DAY), recording.days);
    expect(state).toMatchObject(recording.end);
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
    same(replay(run, commands, DAY), days);
    expect(run).toMatchObject(end);
  });
});
