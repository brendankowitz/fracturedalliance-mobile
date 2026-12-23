/** What is kept between visits: licences, plates, the way through the charter, and the contract being played. */
import { isRecord, isWhole } from '@game/check';
import { CONTRACTS, nextContracts, type ContractId } from '@game/contracts';
import { newGame } from '@game/newGame';
import { mixSeed } from '@game/rng';
import type { BlueprintId } from '@game/rules';
import { dayOf, type GameState, type Rival } from '@game/state';
import type { CaptainId } from '../story/captains';
import type { EndingId } from '../story/endings';
import type { TruthId } from '../story/types';
import { isContract, isSeed, readRun } from './check';
import { fromVersion1 } from './version1';

export const LICENCES = 3;
/** The very first contract is always this gentle rock. */
const FIRST_ROCK = 26;

export interface Settings { readonly sound: boolean; readonly leftHanded: boolean; readonly reducedMotion: boolean }
/** Late Fee, which joins every fight. */
export interface Flagship { readonly hull: 'scout' | 'fighter' | 'bastion'; readonly scars: number; readonly medals: number }

export interface Profile {
  readonly version: 2;
  readonly seed: number;

  // This charter
  readonly charter: number;
  readonly licences: number;
  /** The contract being played, or to be played next. */
  readonly contract: ContractId;
  /** The contracts won so far, in order. */
  readonly path: readonly ContractId[];
  /** Contracts finished in this charter, won or lost, so that every deal is a new rock. */
  readonly attempts: number;
  readonly heard: readonly string[];
  readonly run: GameState | null;
  /** Who really kept the engines burning. The player is not to know. */
  readonly truth: TruthId;
  /** Null until a charter begins with a choice of captain. */
  readonly captain: CaptainId | null;
  readonly blueprints: readonly BlueprintId[];
  readonly trust: Readonly<Record<Rival, number>>;
  readonly flagship: Flagship;
  /** Cells of Anvil where something was destroyed for good. */
  readonly craters: readonly number[];

  // For ever
  readonly flown: boolean;
  readonly plates: readonly number[];
  readonly truthsSeen: readonly TruthId[];
  readonly endings: readonly { readonly truth: TruthId; readonly ending: EndingId }[];
  readonly unlocks: readonly string[];
  /** The best day each contract was won on. */
  readonly best: Readonly<Partial<Record<ContractId, number>>>;
  /** The most haulers filled in the open belt, for each shape of belt. */
  readonly quickBest: Readonly<Record<string, number>>;
  readonly settings: Settings;
}

const TRUTHS: readonly TruthId[] = ['engineer', 'clerk', 'seller', 'vote', 'prospectus', 'family'];
/** The same seed gives the same truth, and nobody gets one again until they have seen them all. */
function pickTruth(seed: number, seen: readonly TruthId[]): TruthId {
  const unseen = TRUTHS.filter((id) => !seen.includes(id)), open = unseen.length > 0 ? unseen : TRUTHS;
  return open[mixSeed(seed, 7) % open.length] ?? 'engineer';
}

type Charter = Pick<Profile, 'licences' | 'contract' | 'path' | 'attempts' | 'heard' | 'run' | 'truth' | 'captain' | 'blueprints' | 'trust' | 'flagship' | 'craters'>;
const freshCharter = (seed: number, seen: readonly TruthId[]): Charter => ({
  licences: LICENCES, contract: '1', path: [], attempts: 0, heard: [], run: null, truth: pickTruth(seed, seen), captain: null, blueprints: [],
  trust: { kryll: 1, hollum: 2, grund: 2 }, flagship: { hull: 'scout', scars: 0, medals: 0 }, craters: [],
});
export const newProfile = (seed: number): Profile => ({
  version: 2, seed, charter: 1, ...freshCharter(seed, []), flown: false, plates: [], truthsSeen: [], endings: [], unlocks: [], best: {}, quickBest: {},
  settings: { sound: true, leftHanded: false, reducedMotion: false },
});

export function deal(profile: Profile): GameState {
  const first = profile.charter === 1 && profile.contract === '1' && profile.attempts === 0;
  // Its place in the list, which for the first two is the number the first released game mixed in.
  const place = Object.keys(CONTRACTS).indexOf(profile.contract) + 1;
  const seed = first ? FIRST_ROCK : [profile.charter, place, profile.attempts].reduce(mixSeed, profile.seed);
  return newGame(profile.contract, seed, { captain: profile.captain, blueprints: profile.blueprints, friend: null, condition: null, terms: [] });
}

/** Where a choice of two is not offered yet, it is the first. Where the charts end, the same one again. */
const after = (won: ContractId): ContractId => nextContracts(won)[0] ?? won;

export function afterWin(profile: Profile, contract: ContractId, day: number): Profile {
  const { plate } = CONTRACTS[contract];
  return {
    ...profile, run: null, heard: [], attempts: profile.attempts + 1,
    contract: after(contract),
    path: profile.path.includes(contract) ? profile.path : [...profile.path, contract],
    plates: profile.plates.includes(plate) ? profile.plates : [...profile.plates, plate],
    best: { ...profile.best, [contract]: Math.min(day, profile.best[contract] ?? Infinity) },
  };
}
export const afterLoss = (profile: Profile): Profile =>
  ({ ...profile, run: null, heard: [], attempts: profile.attempts + 1, licences: profile.licences - 1 });
/** Banks a contract that has ended. One that has not is left alone. */
export const settle = (profile: Profile, run: GameState): Profile =>
  run.result === 'won' ? afterWin(profile, run.contract, dayOf(run)) : run.result === 'lost' ? afterLoss(profile) : profile;
/** What was found and unlocked is kept. The rocks, and the truth, are dealt afresh. */
export const newCharter = (profile: Profile, seed: number): Profile =>
  ({ ...profile, seed, charter: profile.charter + 1, ...freshCharter(seed, profile.truthsSeen) });

/** Those of a list that pass, each once. */
function those<T extends string | number>(value: unknown, good: (item: unknown) => item is T): readonly T[] {
  return Array.isArray(value) ? [...new Set(value.filter(good))] : [];
}
/** The numbers of a record that pass, under keys that pass. */
function numbers(value: unknown, key: (key: string) => boolean, least: number): Record<string, number> {
  if (!isRecord(value)) return {};
  return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, number] => key(entry[0]) && isWhole(entry[1], least)));
}
const oneOf = <T extends string>(...all: readonly T[]) => (value: unknown): value is T => (all as readonly unknown[]).includes(value);
const isTruth = oneOf(...TRUTHS), isEnding = oneOf<EndingId>('ram', 'tell', 'sell');
const isCaptain = oneOf<CaptainId>('racer', 'union', 'smuggler', 'botanist', 'cartographer', 'debtor');
const isBlueprint = oneOf<BlueprintId>('split', 'hungry', 'cold', 'veins', 'paper', 'loud', 'hold', 'wells', 'friends', 'salvage', 'glass', 'buried', 'insured');
const isText = (value: unknown): value is string => typeof value === 'string';
const isPlate = (value: unknown): value is number => isWhole(value, 1, 7);
const isCell = (value: unknown): value is number => isWhole(value, 0, 35);

/**
 * Reads a save, or null when it is missing, unreadable or from some other version. Whatever is damaged in it is put
 * right on its own, so that one bad field never costs the plates. `spare` is the seed for when the saved one is lost.
 */
export function parseProfile(text: string | null, spare = 1): Profile | null {
  if (text === null) return null;
  let data: unknown;
  try { data = JSON.parse(text); } catch { return null; }
  if (!isRecord(data)) return null;
  if (data['version'] === 1) data = fromVersion1(data);
  if (!isRecord(data) || data['version'] !== 2) return null;
  const { seed, charter, licences, contract, attempts, flown, truth, captain, trust, flagship, settings } = data;
  const whole = readRun(data['run']), fresh = newProfile(isSeed(seed) ? seed : spare), truthsSeen = those(data['truthsSeen'], isTruth);
  const plates = those(data['plates'], isPlate), path = those(data['path'], isContract);
  const playing = isContract(contract) ? contract : whole?.contract ?? (plates.length > 0 ? '2' : '1');
  const flag = (record: unknown, key: string, usual: boolean): boolean => (isRecord(record) && typeof record[key] === 'boolean' ? record[key] : usual);
  const amount = (record: unknown, key: string, usual: number, most?: number): number => (isRecord(record) && isWhole(record[key], 0, most) ? record[key] : usual);
  const hull = isRecord(flagship) ? flagship['hull'] : null;
  const profile: Profile = {
    ...fresh, contract: playing, path, plates, truthsSeen,
    charter: isWhole(charter, 1) ? charter : fresh.charter,
    licences: isWhole(licences, 0, LICENCES) ? licences : fresh.licences,
    attempts: isWhole(attempts) ? attempts : fresh.attempts,
    heard: Array.isArray(data['heard']) ? data['heard'].filter(isText) : fresh.heard,
    run: whole?.contract === playing ? whole : null,
    truth: isTruth(truth) ? truth : pickTruth(fresh.seed, truthsSeen),
    captain: isCaptain(captain) ? captain : null,
    blueprints: those(data['blueprints'], isBlueprint),
    trust: { kryll: amount(trust, 'kryll', 1, 5), hollum: amount(trust, 'hollum', 2, 5), grund: amount(trust, 'grund', 2, 5) },
    flagship: { hull: hull === 'fighter' || hull === 'bastion' ? hull : 'scout', scars: amount(flagship, 'scars', 0), medals: amount(flagship, 'medals', 0) },
    craters: those(data['craters'], isCell),
    flown: typeof flown === 'boolean' ? flown : fresh.flown,
    endings: Array.isArray(data['endings']) ? data['endings'].flatMap((e: unknown) => (isRecord(e) && isTruth(e['truth']) && isEnding(e['ending']) ? [{ truth: e['truth'], ending: e['ending'] }] : [])) : [],
    unlocks: those(data['unlocks'], isText),
    best: numbers(data['best'], isContract, 1),
    quickBest: numbers(data['quickBest'], () => true, 0),
    settings: { sound: flag(settings, 'sound', true), leftHanded: flag(settings, 'leftHanded', false), reducedMotion: flag(settings, 'reducedMotion', false) },
  };
  // The game may have grown since the last contract it had was won.
  if (profile.run === null) return path.includes(playing) ? { ...profile, contract: after(playing) } : profile;
  // A save can hold a contract that ended and was never banked.
  return settle(profile, profile.run);
}

/** Where a profile is kept. The web build uses the browser; an app can supply its own. */
export interface ProfileStore { read(): string | null; write(text: string): void }
const KEY = 'fractured-alliance.profile';
export const browserStore: ProfileStore = {
  read() { try { return localStorage.getItem(KEY); } catch { return null; } },
  // A full or forbidden store must not stop the game.
  write(text) { try { localStorage.setItem(KEY, text); } catch { /* The game goes on, unsaved. */ } },
};
