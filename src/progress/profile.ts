/** What is kept between visits: licences, plates, best days, and the contract being played. */
import type { ContractId } from '@game/content';
import { mixSeed } from '@game/rng';
import { dayOf, newGame, type GameState } from '@game/state';

export const LICENCES = 3;
/** The very first contract is always this gentle rock. */
const FIRST_ROCK = 26;

export interface Profile {
  readonly version: 1;
  readonly seed: number;
  readonly charter: number;
  readonly licences: number;
  readonly contract: ContractId;
  readonly attempts: number;
  readonly plates: readonly number[];
  readonly best: Readonly<Partial<Record<ContractId, number>>>;
  readonly sound: boolean;
  readonly flown: boolean;
  readonly heard: readonly string[];
  readonly run: GameState | null;
}

export const newProfile = (seed: number): Profile => ({
  version: 1, seed, charter: 1, licences: LICENCES, contract: 1, attempts: 0, plates: [], best: {}, sound: true, flown: false, heard: [], run: null,
});

export function deal(profile: Profile): GameState {
  const first = profile.charter === 1 && profile.contract === 1 && profile.attempts === 0;
  const seed = first ? FIRST_ROCK : [profile.charter, profile.contract, profile.attempts].reduce(mixSeed, profile.seed);
  return newGame(profile.contract, seed);
}

export function afterWin(profile: Profile, contract: ContractId, day: number): Profile {
  return {
    ...profile, run: null, heard: [], attempts: 0, contract: 2,
    plates: profile.plates.includes(contract) ? profile.plates : [...profile.plates, contract],
    best: { ...profile.best, [contract]: Math.min(day, profile.best[contract] ?? Infinity) },
  };
}
export const afterLoss = (profile: Profile): Profile =>
  ({ ...profile, run: null, heard: [], attempts: profile.attempts + 1, licences: profile.licences - 1 });
/** Banks a contract that has ended. One that has not is left alone. */
export const settle = (profile: Profile, run: GameState): Profile =>
  run.result === 'won' ? afterWin(profile, run.contract, dayOf(run)) : run.result === 'lost' ? afterLoss(profile) : profile;
/** Plates and best days are kept. The rocks are dealt afresh. */
export const newCharter = (profile: Profile, seed: number): Profile =>
  ({ ...profile, seed, charter: profile.charter + 1, licences: LICENCES, contract: 1, attempts: 0, run: null, heard: [] });

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

/** Reads a save, or null when it is missing, damaged or from some other version. */
export function parseProfile(text: string | null): Profile | null {
  if (text === null) return null;
  try {
    const data: unknown = JSON.parse(text);
    if (!isRecord(data) || data['version'] !== 1 || typeof data['seed'] !== 'number' || typeof data['licences'] !== 'number' || !Array.isArray(data['plates'])) return null;
    const run = data['run'], sound = isRecord(run) && run['version'] === 1 && Array.isArray(run['buildings']) && isRecord(run['stores']);
    const profile = { ...newProfile(data['seed']), ...(data as Partial<Profile>), run: sound ? (run as unknown as GameState) : null };
    // A save can hold a contract that ended and was never banked.
    return profile.run === null ? profile : settle(profile, profile.run);
  } catch {
    return null;
  }
}

/** Where a profile is kept. The web build uses the browser; an app can supply its own. */
export interface ProfileStore { read(): string | null; write(text: string): void }
const KEY = 'fractured-alliance.profile';
export const browserStore: ProfileStore = {
  read() { try { return localStorage.getItem(KEY); } catch { return null; } },
  // A full or forbidden store must not stop the game.
  write(text) { try { localStorage.setItem(KEY, text); } catch { /* The game goes on, unsaved. */ } },
};
