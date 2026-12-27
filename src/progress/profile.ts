/** What is kept between visits: licences, plates, the way through the charter, and the contract being played. */
import { promise } from '@game/belt';
import { carryFrom, type Carry } from '@game/carry';
import { isRecord, isWhole } from '@game/check';
import { beltOfDay, CODES } from '@game/code';
import type { Kind } from '@game/content';
import { CONTRACTS, contractsOf, nextContracts, type ContractId } from '@game/contracts';
import { PLAIN_FLAGSHIP } from '@game/fleet';
import type { End } from '@game/harbour';
import { mendJoined } from '@game/joining';
import { newGame } from '@game/newGame';
import { kindOf, scoreOf } from '@game/quick';
import { apply } from '@game/step';
import { CASH_BOX } from '@game/storm';
import { mixSeed } from '@game/rng';
import { BLUEPRINT_IDS, CAPTAIN_IDS, type BlueprintId, type ConditionId, type Scenario } from '@game/rules';
import { dayOf, type GameState } from '@game/state';
import { broughtFrom, canCall, FURNACE_PAYS, mendTale, NEW_TALE, type Burnable, type Tale } from '@game/tale';
import { PLANNED } from '@game/turrets';
import type { CaptainId } from '../story/captains';
import type { EndingId } from '../story/endings';
import { ACCUSATIONS } from '../story/accusation';
import { TAB_CALL } from '../story/tab';
import { TRUTHS as STORY } from '../story/truths';
import type { Effect, TruthId } from '../story/types';
import { isContract, isSeed, readRun } from './check';
import { fromVersion1 } from './version1';

export const LICENCES = 3;
/** The very first contract is always this gentle rock. */
const FIRST_ROCK = 26;

export interface Settings {
  readonly sound: boolean;
  /** The recorded voices of the new story. Null goes with the sound, so that whoever has turned that off is not spoken to. */
  readonly voices: boolean | null;
  readonly leftHanded: boolean;
  /** Less movement. Null follows what the phone is set to. */
  readonly calm: boolean | null;
}
export type Friend = 'hollum' | 'grund';

/** With what one contract leaves for the next. */
export interface Profile extends Carry {
  readonly version: 4;
  readonly seed: number;

  // This charter
  /** What is settled so far in the new story. Null for a charter of the old one, which it stays to its end. */
  readonly tale: Tale | null;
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
  /** Blueprints won and not chosen yet. */
  readonly picks: number;
  /** Whom the blueprint Old friends stands for. */
  readonly friend: Friend | null;
  /** Whom we have named, with the plates on the table. Null until then, and 'nobody' for whoever kept quiet. */
  readonly named: TruthId | 'nobody' | null;
  /** How it ended, and how the one before it did, which the belt remembers. */
  readonly ending: EndingId | null;
  readonly before: EndingId | null;
  /** How the new story ended, once it has. */
  readonly ended: End | null;
  /** What the rock is called. */
  readonly rock: string;

  // For ever
  /** How often everything was forgotten, so that an older tab cannot bring it back. */
  readonly cleared: number;
  readonly plates: readonly number[];
  readonly truthsSeen: readonly TruthId[];
  readonly endings: readonly { readonly truth: TruthId; readonly ending: EndingId }[];
  /** The best day each contract was won on. Those of the new story have goals of their own, and so their own days. */
  readonly best: Readonly<Partial<Record<ContractId, number>>>;
  readonly taleBest: Readonly<Partial<Record<ContractId, number>>>;
  /** The most haulers filled in the open belt, for each shape of belt. */
  readonly quickBest: Readonly<Record<string, number>>;
  /** The open belt left half played. */
  readonly quickRun: GameState | null;
  /** The last belt of the day that was played, and the most haulers filled in it. */
  readonly quickDay: { readonly day: number; readonly best: number } | null;
  readonly settings: Settings;
}

const TRUTHS: readonly TruthId[] = ['engineer', 'clerk', 'seller', 'vote', 'prospectus', 'family'];
/** The same seed gives the same truth, so that a belt code can be given to a friend. */
const truthOf = (seed: number): TruthId => TRUTHS[mixSeed(seed, 7) % TRUTHS.length] ?? 'engineer';
/** The first seed from here on whose truth has not been seen. Once all have been, any will do. */
export function unseenFrom(seed: number, { truthsSeen }: Profile): number {
  if (TRUTHS.every((id) => truthsSeen.includes(id))) return seed;
  let from = seed;
  while (truthsSeen.includes(truthOf(from))) from = (from + 1) % CODES;
  return from;
}

/**
 * The one switch between the two stories: what a new charter begins with. Null is the old story. `NEW_TALE` lets everybody
 * into the new one, and there is no way back from that, because saves will have charters of it. Raise `VERSION` in the same
 * change. A game with version 4 and the switch off takes a tale for its own, and drops what it does not know of it. Only
 * if no release with version 4 ever went out can the number stay, and the test that watches over this be let go.
 */
const BEGINS: Tale | null = null;
/** What the charter after this one begins with. Whoever has been in the new story stays there. */
export const nextTale = ({ tale }: Profile): Tale | null => (tale === null ? BEGINS : NEW_TALE);

type Charter = Pick<Profile, 'tale' | 'licences' | 'contract' | 'path' | 'attempts' | 'heard' | 'run' | 'flown' | 'truth' | 'captain' | 'blueprints' | 'picks' | 'friend' | 'named' | 'ending' | 'before' | 'ended' | 'rock' | 'trust' | 'grudge' | 'refused' | 'flagship' | 'craters' | 'plans' | 'copied' | 'joined' | 'hints'>;
const freshCharter = (seed: number): Charter => ({
  tale: null, licences: LICENCES, contract: '1', path: [], attempts: 0, heard: [], run: null, flown: false, truth: truthOf(seed), captain: null, blueprints: [], picks: 0, friend: null, named: null, ending: null, before: null, ended: null, rock: 'Anvil',
  trust: null, grudge: { kryll: 0, hollum: 0, grund: 0 }, refused: null, flagship: PLAIN_FLAGSHIP, craters: [], plans: [], copied: false, joined: null, hints: 0,
});
export const newProfile = (seed: number): Profile => ({
  version: 4, seed, charter: 1, ...freshCharter(seed), cleared: 0, plates: [], truthsSeen: [], endings: [], unlocks: [], best: {}, taleBest: {}, quickBest: {}, quickRun: null, quickDay: null,
  settings: { sound: true, voices: null, leftHanded: false, calm: null },
});

/** Half of all contracts have a quiet sky. An old minefield needs a map to lie on. */
const SKIES: readonly (ConditionId | null)[] = [null, null, null, null, 'dust', 'frost', 'rush', 'festival'];
const SKIES_WITH_MAP: typeof SKIES = [...SKIES, null, 'minefield'];
/**
 * Whoever is still learning what rent is has enough to house without a crowd, and under demands every 12 days one cannot
 * be paid for. Trying again would bring the same sky.
 */
const NO_FESTIVAL: readonly ContractId[] = ['1', '2', '4'];

const carryOf = ({ trust, grudge, refused, flagship, craters, plans, copied, joined, unlocks, hints }: Profile): Carry => ({ trust, grudge, refused, flagship, craters, plans, copied, joined, unlocks, hints });

/** Where the ore is found again after a loss, and what the sky is like, come from the charter's own number. */
function siteOf(profile: Profile): { readonly seed: number; readonly condition: ConditionId | null } {
  const first = profile.charter === 1 && profile.contract === '1';
  // Its place in the list, which for the first two is the number the first released game mixed in.
  const place = Object.keys(contractsOf(profile.tale)).indexOf(profile.contract) + 1;
  const seed = first && profile.attempts === 0 ? FIRST_ROCK : [place, profile.attempts].reduce(mixSeed, profile.seed);
  // The sky stays the same when a contract is tried again. A charter from before there were captains stays as quiet as it was.
  const skies = contractsOf(profile.tale)[profile.contract].belt === undefined ? SKIES : SKIES_WITH_MAP, sky = skies[mixSeed(mixSeed(profile.seed, place), 11) % skies.length] ?? null;
  return { seed, condition: first || profile.captain === null || (sky === 'festival' && NO_FESTIVAL.includes(profile.contract)) ? null : sky };
}
export const conditionOf = (profile: Profile): ConditionId | null => siteOf(profile).condition;
/** Deals the contract that is next. `again`: on the rock and under the sky of a run that is played already, which an earlier version may have dealt in another way. */
export function deal(profile: Profile, again: Pick<GameState, 'seed' | 'condition'> = siteOf(profile)): GameState {
  const { seed, condition } = again, { captain, blueprints, friend } = profile;
  const state = newGame(profile.contract, seed, { captain, blueprints, friend, condition, terms: [], shape: null, scenario: null, carry: carryOf(profile), tale: profile.tale });
  // Contract 3a is where a second rock and freighters come in.
  if (!profile.path.includes('3a')) promise(state);
  // Whoever has had ships of their own has never had missiles.
  if (profile.path.includes('5a')) state.sides.loan = 'missiles';
  if (profile.contract === '7' && profile.tale === null) Object.assign(state.court, { truth: profile.truth, named: profile.named === profile.truth });
  const [anvil] = state.belt.map;
  if (anvil !== undefined) state.belt.map[0] = { ...anvil, name: profile.rock };
  remember(state, profile);
  state.credits += profile.tale?.brings ?? 0;
  if (isPaid(profile)) state.credits += FURNACE_PAYS;
  if (hasBox(profile)) state.credits += CASH_BOX;
  // Whoever was named for nothing still thinks about it, every time that the contract begins.
  for (const effect of wrongly(profile)) apply(state, { type: 'effect', rock: 0, effect });
  return state;
}

/** The belt remembers how the last charter ended. Truces and trust wait for the first contract in which anybody can be called, and are carried on from there. */
function remember(state: GameState, { before, path, trust, tale }: Profile): void {
  // A charter that starts at contract 4 has a path that nobody has flown.
  const calls = (id: ContractId): boolean => contractsOf(tale)[id].views.includes('comms'), meets = calls(state.contract) && (trust === null || !path.some(calls));
  state.court.before = before;
  // Every win leaves trust behind, so without any this is still the first contract of the charter, however often it was lost.
  if (before === 'sell' && trust === null) state.credits += RICH;
  if (before === 'sell' && meets) for (const who of ['kryll', 'hollum', 'grund'] as const) state.relations.trust[who] = Math.max(0, state.relations.trust[who] - 1);
  if (before === 'tell' && meets) for (const who of ['kryll', 'hollum', 'grund'] as const) state.relations.truce[who] = state.tick;
}
/** Whoever stormed the court in the contract before this one comes home with its cash box, and has it again when that has to be begun again. */
const hasBox = ({ tale, path }: Profile): boolean => tale?.vex === 'stormed' && contractsOf(tale)[path.at(-1) ?? '1'].storm !== undefined;
/** What is left of what Helion paid, by the time there is another rock. */
const RICH = 400;

/** What naming somebody costs when it was not them. */
const wrongly = ({ contract, named, truth }: Profile): readonly Effect[] => (contract !== '7' || named === null || named === 'nobody' || named === truth ? [] : ACCUSATIONS[named].cost);
/** Whether the plates still have to be laid out, and somebody named or nobody. */
export const mustName = ({ tale, contract, named, run, ending }: Profile): boolean => tale === null && contract === '7' && named === null && run === null && ending === null;
export const name = (profile: Profile, who: TruthId | 'nobody'): Profile => (mustName(profile) ? { ...profile, named: who } : profile);

/** The one after it. The same one stays where the charts end, and where there are two to choose from. */
function after(won: ContractId, tale: Tale | null): ContractId {
  const next = nextContracts(won, tale);
  return next.length === 1 ? next[0] ?? won : won;
}
const plateFrom = (id: ContractId, tale: Tale): number => contractsOf(tale)[id].plate;
/** The recording that was won, and that nobody has burned or kept yet. */
export function undecided({ tale, run, path }: Profile): Burnable | null {
  if (tale === null || run !== null) return null;
  return ([1, 2, 3, 4] as const).find((n) => path.some((id) => plateFrom(id, tale) === n) && !tale.kept.includes(n) && !tale.burned.includes(n)) ?? null;
}
export function decide(profile: Profile, what: 'kept' | 'burned'): Profile {
  const { tale } = profile, n = undecided(profile);
  return tale === null || n === null ? profile : { ...profile, tale: { ...tale, [what]: [...tale[what], n] } };
}
/** Whether what was won last has been burned. The money comes with the next contract, and again when that has to be begun again. */
function isPaid({ tale, path }: Profile): boolean {
  const last = path.at(-1);
  return tale !== null && last !== undefined && tale.burned.some((n) => n === plateFrom(last, tale));
}
/** What happens to Odo's boat comes after contract 2, before anything else is chosen. */
const PARTED = '2-parted';
export const isParting = ({ tale, run, contract, path, heard }: Profile): boolean => tale !== null && run === null && contract === '2' && path.includes('2') && !heard.includes(PARTED);
/** How many of those who call with the news have been heard. Whoever comes back after a break goes on from there. */
const NEWS = '2-news-';
export const newsHeard = ({ heard }: Profile): number => heard.filter((id) => id.startsWith(NEWS)).length;
export function hearNews(profile: Profile, of: number): Profile {
  if (!isParting(profile)) return profile;
  const n = newsHeard(profile) + 1;
  return { ...profile, heard: [...profile.heard, `${NEWS}${n}`, ...(n >= of ? [PARTED] : [])] };
}
/** What was said between a captain and the others when they first met is not said again in the same charter, nor what a full tab is. */
export const LASTING = 'captain-';
/** What of it was heard, by the names that the words know it by. */
export const lastingNames = (heard: readonly string[]): readonly string[] => heard.flatMap((id) => (id.startsWith(LASTING) ? [id.slice(LASTING.length)] : []));
/** Left when a truce with Vex is really signed. The words that ask for it are in src/story/tale/contract-5.ts. */
export const TRUCE_SIGNED = `${LASTING}truce-signed`;
/** Odo's call for help, and that he was fetched. Once in a charter, also when the contract has to be begun again. */
export const SOS_HEARD = `${LASTING}3-sos`;
export const FETCHED = `${LASTING}fetched`;
/** What whoever has him in the store room has heard. */
export const ABOARD: readonly string[] = [SOS_HEARD, FETCHED, `${LASTING}3-aboard`, `${LASTING}3-mirrel`];
export const mustFetch = ({ tale, heard }: Profile): boolean => tale !== null && heard.includes(SOS_HEARD) && !heard.includes(FETCHED);
/** Goes on with the story. Only a flight that was flown to its end can be skipped in the charters after this one: another may never have been seen. */
export const fetched = (profile: Profile, flown: boolean): Profile => (mustFetch(profile) ? { ...profile, heard: [...profile.heard, FETCHED], unlocks: flown ? [...new Set([...profile.unlocks, FETCHED])] : profile.unlocks } : profile);
/** Whether the flight was ever flown, in whichever charter. */
export const hasFetched = ({ unlocks }: Profile): boolean => unlocks.includes(FETCHED);
/** The contracts the player has to choose between before going on. Empty when there is nothing to choose. */
export function choicesOf({ tale, run, path, contract }: Profile): readonly ContractId[] {
  const next = run === null && path.includes(contract) ? nextContracts(contract, tale) : [];
  return next.length > 1 ? next : [];
}
export const choose = (profile: Profile, contract: ContractId): Profile => (choicesOf(profile).includes(contract) ? { ...profile, contract, flown: false } : profile);

/** Whether anything is left in this game for a captain or a blueprint to change. */
const matters = (...where: readonly ContractId[]): boolean => where.some((id) => CONTRACTS[id].ready);
const WAITS: Readonly<Partial<Record<CaptainId | BlueprintId, readonly ContractId[]>>> = {
  cartographer: ['3a', '4'], racer: ['4', '5a'], friends: ['3a', '3b', '4'], split: ['5b', '6', '7'], cold: ['6', '7'], glass: ['5a', '6', '7'],
};
/** Three of a list, always the same ones for the same number. */
function threeOf<T extends CaptainId | BlueprintId>(all: readonly T[], seed: number): readonly T[] {
  const left = all.filter((id) => matters(...(WAITS[id] ?? ['1']))), three: T[] = [];
  for (let n = 0; n < 3 && left.length > 0; n += 1) three.push(...left.splice(mixSeed(seed, n) % left.length, 1));
  return three;
}
export const captainsFor = (seed: number): readonly CaptainId[] => threeOf(CAPTAIN_IDS, mixSeed(seed, 21));
/** The blueprints to choose one of now. Empty when none is owed. */
export const blueprintsFor = ({ seed, picks, blueprints }: Profile): readonly BlueprintId[] =>
  (picks === 0 ? [] : threeOf(BLUEPRINT_IDS.filter((id) => !blueprints.includes(id)), mixSeed(mixSeed(seed, 22), blueprints.length)));
export const pick = (profile: Profile, id: BlueprintId, friend: Friend | null): Profile =>
  (blueprintsFor(profile).includes(id) ? { ...profile, blueprints: [...profile.blueprints, id], picks: profile.picks - 1, friend: id === 'friends' ? friend : profile.friend } : profile);

/** What is said once in a charter about how the one before it ended. */
export const REMEMBERED = 'before-';
/** The crew write down whatever sounded odd, for when there is somebody to name. */
const CLUES: ReadonlySet<string> = new Set(STORY.flatMap(({ tell, falseTrail }) => [...tell.calls, ...falseTrail.calls].map(({ id }) => id)));
export const lasting = (heard: readonly string[]): readonly string[] => heard.filter((id) => id.startsWith(LASTING) || id.startsWith(REMEMBERED) || CLUES.has(id) || id === TAB_CALL.id);

export function afterWin(profile: Profile, contract: ContractId, day: number): Profile {
  const { tale } = profile, { plate } = contractsOf(tale)[contract], next = after(contract, tale), best = tale === null ? 'best' : 'taleBest';
  return {
    ...profile, run: null, flown: next === contract, heard: lasting(profile.heard), attempts: profile.attempts + 1,
    contract: next, picks: profile.picks + (profile.path.includes(contract) || contract === '7' ? 0 : 1),
    path: profile.path.includes(contract) ? profile.path : [...profile.path, contract],
    // These are words of the old story.
    plates: tale !== null || profile.plates.includes(plate) ? profile.plates : [...profile.plates, plate],
    [best]: { ...profile[best], [contract]: Math.min(day, profile[best][contract] ?? Infinity) },
  };
}
export const afterLoss = (profile: Profile): Profile =>
  ({ ...profile, run: null, heard: lasting(profile.heard), attempts: profile.attempts + 1, licences: profile.licences - 1 });
/** The last contract ends the charter as well: in one of two ways in the new story, and in the old one in one of three, where what really happened is known for good. */
function finish(profile: Profile, { contract, court: { phase }, harbour: { end } }: GameState): Profile {
  if (profile.tale !== null) return contract === '7' ? { ...profile, ended: end } : profile;
  if ( contract !== '7' || !isEnding(phase)) return profile;
  const { truth, endings, truthsSeen } = profile, seen = endings.some((each) => each.truth === truth && each.ending === phase);
  return { ...profile, ending: phase, endings: seen ? endings : [...endings, { truth, ending: phase }], truthsSeen: truthsSeen.includes(truth) ? truthsSeen : [...truthsSeen, truth] };
}
/** Banks a contract that has ended. One that has not is left alone. A lost one starts again from what the last one won left, but for unlocks, hints and plans: what we have learned stays learned. */
export function settle(profile: Profile, run: GameState): Profile {
  if (run.result === null) return profile;
  if (run.mode === 'quick') {
    const score = scoreOf(run), kind = kindOf(run), { quickDay } = profile;
    return {
      ...profile, quickRun: null, unlocks: [...new Set([...profile.unlocks, ...run.finds.unlocks])], quickBest: { ...profile.quickBest, [kind]: Math.max(score, profile.quickBest[kind] ?? 0) },
      quickDay: quickDay !== null && beltOfDay(quickDay.day) === run.seed && run.quick.scenario === null ? { ...quickDay, best: Math.max(score, quickDay.best) } : quickDay,
    };
  }
  // A quick round played in the meantime may have turned up things that this contract knows nothing of.
  const carry = carryFrom(run, carryOf(profile)), { end } = run.harbour, seen = run.result === 'won' && end !== null ? [END_SEEN[end]] : [], unlocks = [...new Set([...profile.unlocks, ...carry.unlocks, ...seen, ...(run.result === 'won' ? leftOpen(end, run.tale) : [])])];
  return run.result === 'won' ? { ...finish(afterWin(profile, run.contract, dayOf(run)), run), ...carry, unlocks, tale: run.tale === null ? null : { ...run.tale, brings: broughtFrom(run.credits) } } : { ...afterLoss(profile), unlocks, hints: carry.hints, plans: carry.plans, copied: carry.copied };
}
/** Which ends of the new story have been seen is kept with everything else that is known for good. */
export const END_SEEN: Readonly<Record<End, string>> = { choice: 'end-choice', force: 'end-force' };
export const hasSeen = ({ unlocks }: Profile, end: End): boolean => unlocks.includes(END_SEEN[end]);
/** Kept for good beside them: the harbour was taken by force where the call could have been made. The next charter forgets whom we asked. */
export const CHOICE_OPEN = 'choice-open';
const leftOpen = (end: End | null, tale: Tale | null): readonly string[] => (end === 'force' && tale !== null && canCall(tale) ? [CHOICE_OPEN] : []);
/** Whether an end that has not been seen could have been chosen at the gate where the other was. By force can always be. */
export const wasOpen = ({ unlocks }: Profile, end: End): boolean => end === 'force' || unlocks.includes(CHOICE_OPEN);
/** Which end leaves each of the two belts behind. */
export const LEFT_BY: Readonly<Record<Scenario, End>> = { patches: 'choice', owned: 'force' };
export const BELT_AFTER: Readonly<Record<End, Scenario>> = { choice: 'patches', force: 'owned' };
export const ENDS: readonly End[] = ['choice', 'force'];
export const scenariosFor = (profile: Profile): readonly Scenario[] => (Object.keys(LEFT_BY) as Scenario[]).filter((scenario) => hasSeen(profile, LEFT_BY[scenario]));

/** Whether nothing has been done in this charter yet, not even a captain chosen. */
export const isUntouched = ({ captain, contract, attempts, run, path }: Profile): boolean => captain === null && contract === '1' && attempts === 0 && run === null && path.length === 0;
/** A charter that got as far as contract 4 lets the next one start past what teaches the game, with two blueprints. Whoever comes from the old story has the new one to hear from the start. */
export const canSkipAhead = (profile: Profile): boolean => matters('4') && (profile.tale !== null || nextTale(profile) === null) && Number.parseInt(profile.contract) >= 4;
/** As if by way of 3b, so that head office still lends the rock and the freighter that 3a would have shown them. Whoever comes this far has plans for the twin turret. */
const HEAD_START = { contract: '4', path: ['1', '2', '3b'], picks: 2, plans: ['turret'] } as const;
/** In the new story contracts 1 and 2 are won, and what happens to Odo after them is still to be heard. Nobody was asked about the two recordings, so both are kept. */
const TALE_START = { contract: '2', path: ['1', '2'], picks: 2, plans: ['turret'], tale: { ...NEW_TALE, kept: [1, 2] } } as const;
/** What was found and unlocked is kept. The rocks, and the truth, are dealt afresh. */
export const newCharter = (profile: Profile, seed: number, captain: CaptainId | null = null, ahead = false): Profile => ({
  ...profile, seed, charter: profile.charter + (isUntouched(profile) ? 0 : 1), ...freshCharter(seed), tale: nextTale(profile), before: nextTale(profile) === null ? profile.ending : null, rock: profile.rock, captain, ...(ahead && canSkipAhead(profile) ? nextTale(profile) === null ? HEAD_START : TALE_START : {}),
});

/** How far a save is: how often everything was forgotten, the charter, the contracts won in it, and then those played at all, because trying the same one again and again is no way forward. None of these ever goes back. */
const farOf = ({ cleared, charter, path, attempts }: Profile): readonly number[] => [cleared, charter, path.length, attempts];
/** Whether one of two saves is further on. */
export function isAhead(one: Profile, other: Profile): boolean {
  const there = farOf(other), step = farOf(one).map((far, n) => far - (there[n] ?? 0)).find((more) => more !== 0);
  return step !== undefined && step > 0;
}
/** The best of two records, each under its own key. */
function bestOf(better: (a: number, b: number) => number, one: Readonly<Record<string, number>>, other: Readonly<Record<string, number>>): Record<string, number> {
  return { ...one, ...Object.fromEntries(Object.entries(other).map(([key, value]) => [key, better(value, one[key] ?? value)])) };
}
/**
 * What this tab has, with what another one has saved since. The charter that is further on goes on. While neither is,
 * the save is the later of the two, so it only yields to what is being played here: `open`. What is kept for ever only
 * grows, unless everything was forgotten in one of the two.
 */
export function joined(mine: Profile, theirs: Profile, open: GameState['mode'] | null): Profile {
  if (mine.cleared !== theirs.cleared) return mine.cleared > theirs.cleared ? mine : theirs;
  const { quickDay } = mine, quickRun = open === 'quick' ? mine.quickRun : theirs.quickRun, ours = isAhead(mine, theirs) || (open === 'contract' && !isAhead(theirs, mine)), day = theirs.quickDay, seen = (each: Profile['endings'][number]): boolean => mine.endings.some(({ truth, ending }) => truth === each.truth && ending === each.ending);
  return {
    ...(ours ? mine : theirs), settings: theirs.settings, quickRun,
    plates: [...new Set([...mine.plates, ...theirs.plates])], truthsSeen: [...new Set([...mine.truthsSeen, ...theirs.truthsSeen])], unlocks: [...new Set([...mine.unlocks, ...theirs.unlocks])],
    endings: [...mine.endings, ...theirs.endings.filter((each) => !seen(each))],
    best: bestOf(Math.min, mine.best, theirs.best), taleBest: bestOf(Math.min, mine.taleBest, theirs.taleBest), quickBest: bestOf(Math.max, mine.quickBest, theirs.quickBest),
    quickDay: quickDay === null || day === null ? quickDay ?? day : quickDay.day === day.day ? { ...quickDay, best: Math.max(quickDay.best, day.best) } : quickDay.day > day.day ? quickDay : day,
  };
}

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
const isPlan = oneOf<Kind>(...PLANNED), isCaptain = oneOf(...CAPTAIN_IDS), isBlueprint = oneOf(...BLUEPRINT_IDS);
const isText = (value: unknown): value is string => typeof value === 'string';
/**
 * A window with an older game leaves whatever has a higher number than its own alone, and would write its own old run over
 * the rest. Version 3 only has a new number. Version 4 knows of two stories, and every save before it is of the old one.
 */
const VERSION = 4;
const isVersion = (value: unknown): boolean => isWhole(value, 2, VERSION);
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
  if (!isRecord(data) || !isVersion(data['version'])) return null;
  const { seed, charter, licences, contract, attempts, flown, truth, captain, picks, friend, trust, grudge, refused, flagship, quickDay, settings, named, ending, before, ended, rock, joined } = data;
  const whole = readRun(data['run']), belt = readRun(data['quickRun']), fresh = newProfile(isSeed(seed) ? seed : spare), truthsSeen = those(data['truthsSeen'], isTruth);
  // A charter of the new story stays one, however damaged its choices are.
  const tale = isRecord(data['tale']) ? mendTale(data['tale']) : data['tale'] === null ? null : whole?.tale ?? null, known = (value: unknown): value is ContractId => isContract(value, tale);
  const plates = those(data['plates'], isPlate), path = those(data['path'], known);
  const by = tale !== null && path.includes('7') && (ended === 'choice' || ended === 'force') ? ended : null;
  const playing = known(contract) ? contract : whole?.contract ?? (plates.length > 0 ? '2' : '1');
  const flag = (record: unknown, key: string, usual: boolean): boolean => (isRecord(record) && typeof record[key] === 'boolean' ? record[key] : usual);
  const flagOrNull = (record: unknown, key: string): boolean | null => (isRecord(record) && typeof record[key] === 'boolean' ? record[key] : null);
  const amount = (record: unknown, key: string, usual: number, most?: number): number => (isRecord(record) && isWhole(record[key], 0, most) ? record[key] : usual);
  const hull = isRecord(flagship) ? flagship['hull'] : null;
  const profile: Profile = {
    ...fresh, tale, contract: playing, path, plates, truthsSeen,
    cleared: amount(data, 'cleared', 0),
    charter: isWhole(charter, 1) ? charter : fresh.charter,
    licences: isWhole(licences, 0, LICENCES) ? licences : fresh.licences,
    attempts: isWhole(attempts) ? attempts : fresh.attempts,
    heard: Array.isArray(data['heard']) ? data['heard'].filter(isText) : fresh.heard,
    run: whole?.contract === playing && whole.mode === 'contract' && (whole.tale === null) === (tale === null) ? whole : null,
    truth: isTruth(truth) ? truth : fresh.truth,
    captain: isCaptain(captain) ? captain : null,
    blueprints: those(data['blueprints'], isBlueprint),
    picks: isWhole(picks, 0, 2) ? picks : 0,
    friend: friend === 'hollum' || friend === 'grund' ? friend : null,
    named: isTruth(named) || named === 'nobody' ? named : null, ending: isEnding(ending) ? ending : null, before: isEnding(before) ? before : null, ended: by, rock: isText(rock) && rock.trim() !== '' ? rock.slice(0, 12) : fresh.rock,
    trust: isRecord(trust) ? { kryll: amount(trust, 'kryll', 1, 5), hollum: amount(trust, 'hollum', 2, 5), grund: amount(trust, 'grund', 2, 5) } : null,
    grudge: { kryll: amount(grudge, 'kryll', 0, 5), hollum: amount(grudge, 'hollum', 0, 5), grund: amount(grudge, 'grund', 0, 5) },
    refused: refused === 'hollum' || refused === 'grund' ? refused : null,
    flagship: { hull: hull === 'fighter' || hull === 'bastion' ? hull : 'scout', scars: amount(flagship, 'scars', 0), medals: amount(flagship, 'medals', 0) },
    craters: those(data['craters'], isCell),
    flown: typeof flown === 'boolean' ? flown : fresh.flown,
    endings: Array.isArray(data['endings']) ? data['endings'].flatMap((e: unknown) => (isRecord(e) && isTruth(e['truth']) && isEnding(e['ending']) ? [{ truth: e['truth'], ending: e['ending'] }] : [])) : [],
    // Before there were plans anybody could build the twin turret from contract 2 on, also whoever lost that one. More tries than wins tell of a loss. Whoever is playing it now has them in the run, and keeps them when it is started again.
    plans: data['plans'] === undefined && (path.some((id) => id !== '1') || (playing !== '1' && (whole?.contract === playing || isWhole(attempts, path.length + 1)))) ? ['turret'] : those(data['plans'], isPlan),
    copied: flag(data, 'copied', false),
    joined: mendJoined(joined, tale),
    // One that was finished before it was kept whether the call could have been made still knows it.
    unlocks: [...new Set([...those(data['unlocks'], isText), ...leftOpen(by, tale)])],
    hints: amount(data, 'hints', 0, 4),
    // Also of contracts that only a later version can play, so that going back to this one loses nothing.
    best: numbers(data['best'], (id) => Object.hasOwn(CONTRACTS, id), 1), taleBest: numbers(data['taleBest'], (id) => Object.hasOwn(CONTRACTS, id), 1),
    quickBest: numbers(data['quickBest'], () => true, 0),
    quickRun: belt?.mode === 'quick' ? belt : null,
    quickDay: isRecord(quickDay) && isWhole(quickDay['day'], 0) && isWhole(quickDay['best'], 0) ? { day: quickDay['day'], best: quickDay['best'] } : null,
    settings: { sound: flag(settings, 'sound', true), voices: flagOrNull(settings, 'voices'), leftHanded: flag(settings, 'leftHanded', false), calm: flagOrNull(settings, 'calm') },
  };
  // A save can hold a game that ended and was never banked.
  const banked = profile.quickRun === null ? profile : settle(profile, profile.quickRun);
  // The game may have grown since the last contract it had was won.
  if (banked.run !== null) return settle(banked, banked.run);
  const next = path.includes(playing) ? after(playing, tale) : playing;
  return next === playing ? banked : { ...banked, contract: next, flown: false };
}

/** Whether a round of the belt goes on although an older window has saved less of it, or none. One that was finished there has left its score, and is over. */
function outlasts(ours: GameState | null, { quickRun: belt, quickBest }: Profile): boolean {
  if (ours === null) return false;
  return belt === null ? (quickBest[kindOf(ours)] ?? -1) < scoreOf(ours) : belt.seed === ours.seed && belt.tick < ours.tick;
}
/**
 * Reads what another tab has saved, which may be an older version of the game. What that one knows nothing of stays as
 * it is here, and so does a run that arrived damaged. Null when nothing in it can be read.
 */
export function parseOther(text: string | null, mine: Profile): Profile | null {
  if (text === null || parseProfile(text) === null) return null;
  const data = JSON.parse(text) as Readonly<Record<string, unknown>>, { cleared, rock, plans } = mine;
  const same = data['charter'] === mine.charter && data['seed'] === mine.seed;
  // A save from before there were plans says by itself who has them.
  // Nor does it know of the new story, so whatever it says nothing of that in is a charter of the old one.
  const kept = same ? { ...mine, tale: null, joined: null, plans: plans.length > 0 ? plans : undefined } : { cleared, rock, before: mine.ending ?? mine.before };
  const theirs = parseProfile(JSON.stringify({ ...kept, ...data }));
  if (theirs === null) return null;
  const damaged = (key: 'run' | 'quickRun'): boolean => (data[key] ?? null) !== null && readRun(data[key]) === null;
  // An older window leaves a save of this version alone, so an older one that comes after it was on its way before, or everything was forgotten there. Then whichever run has had fewer days is the older one.
  const older = data['version'] !== VERSION, quickRun = damaged('quickRun') || (older && outlasts(mine.quickRun, theirs)) ? mine.quickRun : theirs.quickRun;
  if (older && !isAhead(theirs, mine)) {
    const { settings, plates, truthsSeen, endings, unlocks, best, quickBest, quickDay } = theirs;
    if (mine.tale !== null || (mine.run !== null && (theirs.run?.tick ?? -1) < mine.run.tick)) return { ...mine, settings, plates, truthsSeen, endings, unlocks, best, quickBest, quickDay, quickRun };
    return { ...theirs, quickRun };
  }
  // A contract won or lost there since then has left ours behind.
  const level = same && data['attempts'] === mine.attempts && theirs.path.length === mine.path.length;
  return {
    ...theirs, ...(level && damaged('run') ? { run: mine.run, heard: mine.heard } : {}),
    quickRun,
  };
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
    const { version, contract, tale } = data;
    return Number(version) > VERSION || (isVersion(version) && typeof contract === 'string' && Object.hasOwn(CONTRACTS, contract) && !isContract(contract, isRecord(tale) ? NEW_TALE : null));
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
/** Where the new story is tried out by address, apart from whatever the player has. */
const TALE_KEY = 'fractured-alliance.tale';
const readKey = (key: string): string | null => { try { return localStorage.getItem(key); } catch { return null; } };
// A full or forbidden store must not stop the game.
const writeKey = (key: string) => (text: string): void => { try { localStorage.setItem(key, text); } catch { /* The game goes on, unsaved. */ } };
export const browserStore: ProfileStore = { read: () => readKey(KEY), readOld: () => readKey(OLD_KEY), write: writeKey(KEY) };
export const taleStore: ProfileStore = { read: () => readKey(TALE_KEY), write: writeKey(TALE_KEY) };
