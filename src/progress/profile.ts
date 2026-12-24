/** What is kept between visits: licences, plates, the way through the charter, and the contract being played. */
import { carryFrom, type Carry } from '@game/carry';
import { isRecord, isWhole } from '@game/check';
import { CONTRACTS, nextContracts, type ContractId } from '@game/contracts';
import { PLAIN_FLAGSHIP } from '@game/fleet';
import { promise } from '@game/belt';
import { newGame } from '@game/newGame';
import { mixSeed } from '@game/rng';
import type { BlueprintId } from '@game/rules';
import { dayOf, type GameState } from '@game/state';
import type { CaptainId } from '../story/captains';
import type { EndingId } from '../story/endings';
import type { TruthId } from '../story/types';
import { isContract, isSeed, readRun } from './check';
import { fromVersion1 } from './version1';

export const LICENCES = 3;
/** The very first contract is always this gentle rock. */
const FIRST_ROCK = 26;

export interface Settings { readonly sound: boolean; readonly leftHanded: boolean; readonly reducedMotion: boolean }

/** With what one contract leaves for the next. */
export interface Profile extends Carry {
  readonly version: 2;
  readonly seed: number;

  // This charter
  readonly charter: number;
  readonly licences: number;
  /** The contract being played, or to be played next. While it is one that was won, the player has yet to choose between those after it. */
  readonly contract: ContractId;
  /** The contracts won so far, in order. */
  readonly path: readonly ContractId[];
  /** Contracts finished in this charter, won or lost, so that every deal is a new rock. */
  readonly attempts: number;
  readonly heard: readonly string[];
  readonly run: GameState | null;
  /** Whether Anvil has been flown to where this contract is. It is flown to every new one, and stays put after a loss. */
  readonly flown: boolean;
  /** Who really kept the engines burning. The player is not to know. */
  readonly truth: TruthId;
  /** Null until a charter begins with a choice of captain. */
  readonly captain: CaptainId | null;
  readonly blueprints: readonly BlueprintId[];

  // For ever
  readonly plates: readonly number[];
  readonly truthsSeen: readonly TruthId[];
  readonly endings: readonly { readonly truth: TruthId; readonly ending: EndingId }[];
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

type Charter = Pick<Profile, 'licences' | 'contract' | 'path' | 'attempts' | 'heard' | 'run' | 'flown' | 'truth' | 'captain' | 'blueprints' | 'trust' | 'grudge' | 'flagship' | 'craters' | 'hints'>;
const freshCharter = (seed: number, seen: readonly TruthId[]): Charter => ({
  licences: LICENCES, contract: '1', path: [], attempts: 0, heard: [], run: null, flown: false, truth: pickTruth(seed, seen), captain: null, blueprints: [],
  trust: null, grudge: { kryll: 0, hollum: 0, grund: 0 }, flagship: PLAIN_FLAGSHIP, craters: [], hints: 0,
});
export const newProfile = (seed: number): Profile => ({
  version: 2, seed, charter: 1, ...freshCharter(seed, []), plates: [], truthsSeen: [], endings: [], unlocks: [], best: {}, quickBest: {},
  settings: { sound: true, leftHanded: false, reducedMotion: false },
});

const carryOf = ({ trust, grudge, flagship, craters, unlocks, hints }: Profile): Carry => ({ trust, grudge, flagship, craters, unlocks, hints });

export function deal(profile: Profile): GameState {
  const first = profile.charter === 1 && profile.contract === '1' && profile.attempts === 0;
  // Its place in the list, which for the first two is the number the first released game mixed in.
  const place = Object.keys(CONTRACTS).indexOf(profile.contract) + 1;
  const seed = first ? FIRST_ROCK : [profile.charter, place, profile.attempts].reduce(mixSeed, profile.seed);
  const state = newGame(profile.contract, seed, { captain: profile.captain, blueprints: profile.blueprints, friend: null, condition: null, terms: [], carry: carryOf(profile) });
  // Contract 3a is where a second rock and freighters come in.
  if (!profile.path.includes('3a')) promise(state);
  return state;
}

/** The one after it. The same one stays where the charts end, and where there are two to choose from. */
function after(won: ContractId): ContractId {
  const next = nextContracts(won);
  return next.length === 1 ? next[0] ?? won : won;
}
/** The contracts the player has to choose between before going on. Empty when there is nothing to choose. */
export function choicesOf({ run, path, contract }: Profile): readonly ContractId[] {
  const next = run === null && path.includes(contract) ? nextContracts(contract) : [];
  return next.length > 1 ? next : [];
}
export const choose = (profile: Profile, contract: ContractId): Profile => (choicesOf(profile).includes(contract) ? { ...profile, contract, flown: false } : profile);

export function afterWin(profile: Profile, contract: ContractId, day: number): Profile {
  const { plate } = CONTRACTS[contract];
  return {
    ...profile, run: null, flown: false, heard: [], attempts: profile.attempts + 1,
    contract: after(contract),
    path: profile.path.includes(contract) ? profile.path : [...profile.path, contract],
    plates: profile.plates.includes(plate) ? profile.plates : [...profile.plates, plate],
    best: { ...profile.best, [contract]: Math.min(day, profile.best[contract] ?? Infinity) },
  };
}
export const afterLoss = (profile: Profile): Profile =>
  ({ ...profile, run: null, heard: [], attempts: profile.attempts + 1, licences: profile.licences - 1 });
/** Banks a contract that has ended. One that has not is left alone. A lost one starts again from what the last one won left, but for unlocks and hints: what we have learned stays learned. */
export function settle(profile: Profile, run: GameState): Profile {
  if (run.result === null) return profile;
  const carry = carryFrom(run, carryOf(profile));
  return run.result === 'won' ? { ...afterWin(profile, run.contract, dayOf(run)), ...carry } : { ...afterLoss(profile), unlocks: carry.unlocks, hints: carry.hints };
}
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
  const { seed, charter, licences, contract, attempts, flown, truth, captain, trust, grudge, flagship, settings } = data;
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
    trust: isRecord(trust) ? { kryll: amount(trust, 'kryll', 1, 5), hollum: amount(trust, 'hollum', 2, 5), grund: amount(trust, 'grund', 2, 5) } : null,
    grudge: { kryll: amount(grudge, 'kryll', 0, 5), hollum: amount(grudge, 'hollum', 0, 5), grund: amount(grudge, 'grund', 0, 5) },
    flagship: { hull: hull === 'fighter' || hull === 'bastion' ? hull : 'scout', scars: amount(flagship, 'scars', 0), medals: amount(flagship, 'medals', 0) },
    craters: those(data['craters'], isCell),
    flown: typeof flown === 'boolean' ? flown : fresh.flown,
    endings: Array.isArray(data['endings']) ? data['endings'].flatMap((e: unknown) => (isRecord(e) && isTruth(e['truth']) && isEnding(e['ending']) ? [{ truth: e['truth'], ending: e['ending'] }] : [])) : [],
    unlocks: those(data['unlocks'], isText),
    hints: amount(data, 'hints', 0, 4),
    // Also of contracts that only a later version can play, so that going back to this one loses nothing.
    best: numbers(data['best'], (id) => Object.hasOwn(CONTRACTS, id), 1),
    quickBest: numbers(data['quickBest'], () => true, 0),
    settings: { sound: flag(settings, 'sound', true), leftHanded: flag(settings, 'leftHanded', false), reducedMotion: flag(settings, 'reducedMotion', false) },
  };
  // The game may have grown since the last contract it had was won.
  if (profile.run === null) {
    const next = path.includes(playing) ? after(playing) : playing;
    return next === playing ? profile : { ...profile, contract: next, flown: false };
  }
  // A save can hold a contract that ended and was never banked.
  return settle(profile, profile.run);
}

/** Where a profile is kept. The web build uses the browser; an app can supply its own. */
export interface ProfileStore {
  read(): string | null;
  write(text: string): void;
  /** What the first released game left, which is read and never written. */
  readOld?(): string | null;
}

/** Whether a save was written by a later game than this one: in a later version, or on a contract that cannot be played here yet. It is not ours to change. */
export function isNewer(text: string | null): boolean {
  if (text === null) return false;
  try {
    const data: unknown = JSON.parse(text);
    if (!isRecord(data)) return false;
    const { version, contract } = data;
    return Number(version) > 2 || (version === 2 && typeof contract === 'string' && Object.hasOwn(CONTRACTS, contract) && !isContract(contract));
  } catch { return false; }
}
export interface Opened {
  readonly profile: Profile;
  /** False when what is kept there must stay as it is. */
  readonly writable: boolean;
}
export function openProfile(store: ProfileStore, spare: number): Opened {
  const text = store.read(), writable = !isNewer(text);
  const profile = parseProfile(text, spare) ?? (writable ? parseProfile(store.readOld?.() ?? null, spare) : null) ?? newProfile(spare);
  return { profile, writable };
}

const KEY = 'fractured-alliance.profile.2', OLD_KEY = 'fractured-alliance.profile';
const readKey = (key: string): string | null => { try { return localStorage.getItem(key); } catch { return null; } };
export const browserStore: ProfileStore = {
  read: () => readKey(KEY),
  readOld: () => readKey(OLD_KEY),
  // A full or forbidden store must not stop the game.
  write(text) { try { localStorage.setItem(KEY, text); } catch { /* The game goes on, unsaved. */ } },
};
