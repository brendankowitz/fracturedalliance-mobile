/** What is kept between visits: licences, plates, best days, and the contract being played. */
import type { ContractId } from '@game/content';
import { mixSeed } from '@game/rng';
import { dayOf, newGame, type GameState } from '@game/state';
import { isContract, isRecord, isRun, isSeed, isWhole } from './check';

export const LICENCES = 3;
/** The very first contract is always this gentle rock. */
const FIRST_ROCK = 26;

export interface Profile {
  readonly version: 1;
  readonly seed: number;
  readonly charter: number;
  readonly licences: number;
  readonly contract: ContractId;
  /** Contracts finished in this charter, won or lost, so that every deal is a new rock. */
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
    ...profile, run: null, heard: [], attempts: profile.attempts + 1, contract: 2,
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

/** The days that can be read, for contracts that exist. */
function bestDays(value: unknown): Profile['best'] {
  if (!isRecord(value)) return {};
  return Object.fromEntries(Object.entries(value).filter(([id, day]) => isContract(Number(id)) && isWhole(day, 1)));
}

/**
 * Reads a save, or null when it is missing, unreadable or from some other version. Whatever is damaged in it is put
 * right on its own, so that one bad field never costs the plates. `spare` is the seed for when the saved one is lost.
 */
export function parseProfile(text: string | null, spare = 1): Profile | null {
  if (text === null) return null;
  let data: unknown;
  try { data = JSON.parse(text); } catch { return null; }
  if (!isRecord(data) || data['version'] !== 1) return null;
  const { seed, charter, licences, contract, attempts, plates, best, sound, flown, heard, run } = data;
  const whole = isRun(run) ? run : null, fresh = newProfile(isSeed(seed) ? seed : spare);
  const found = Array.isArray(plates) ? [...new Set(plates.filter(isContract))] : fresh.plates;
  const playing = isContract(contract) ? contract : whole?.contract ?? (found.length > 0 ? 2 : 1);
  const profile: Profile = {
    ...fresh, contract: playing, plates: found, best: bestDays(best),
    charter: isWhole(charter, 1) ? charter : fresh.charter,
    licences: isWhole(licences, 0, LICENCES) ? licences : fresh.licences,
    attempts: isWhole(attempts) ? attempts : fresh.attempts,
    sound: typeof sound === 'boolean' ? sound : fresh.sound,
    flown: typeof flown === 'boolean' ? flown : fresh.flown,
    heard: Array.isArray(heard) ? heard.filter((id) => typeof id === 'string') : fresh.heard,
    run: whole?.contract === playing ? whole : null,
  };
  // A save can hold a contract that ended and was never banked.
  return profile.run === null ? profile : settle(profile, profile.run);
}

/** Where a profile is kept. The web build uses the browser; an app can supply its own. */
export interface ProfileStore { read(): string | null; write(text: string): void }
const KEY = 'fractured-alliance.profile';
export const browserStore: ProfileStore = {
  read() { try { return localStorage.getItem(KEY); } catch { return null; } },
  // A full or forbidden store must not stop the game.
  write(text) { try { localStorage.setItem(KEY, text); } catch { /* The game goes on, unsaved. */ } },
};
