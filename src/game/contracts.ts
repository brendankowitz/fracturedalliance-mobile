/** The nine contracts as data. What people say in them is in src/story, and when they say it in src/app/story. */
import type { BeltPlan } from './belt';
import type { Kind, Ore } from './content';
import type { HarbourPlan } from './harbour';
import type { JoinPlan } from './joining';
import type { OrderPlan } from './orders';
import type { Rival } from './state';
import type { Tale } from './tale';

export type ContractId = '1' | '2' | '3a' | '3b' | '4' | '5a' | '5b' | '6' | '7';
/** The five buttons under the thumb. */
export type NavView = 'scan' | 'rock' | 'fleet' | 'trade' | 'comms';

export type Goal =
  | { readonly kind: 'ship'; readonly crates: number }
  | { readonly kind: 'shipOre'; readonly ore: Ore; readonly crates: number }
  | { readonly kind: 'orders'; readonly orders: number }
  | { readonly kind: 'survive'; readonly days: number }
  /** The open belt's: give every hauler what it asks for. It is never met. */
  | { readonly kind: 'haulers' }
  | { readonly kind: 'destroyShip'; readonly ship: string }
  /** So many buildings flattened by one barrage. */
  | { readonly kind: 'barrage'; readonly buildings: number }
  /** Break the command of either of the two, or reach this much trust with both. */
  | { readonly kind: 'breakOrPeace'; readonly trust: number }
  | { readonly kind: 'reach'; readonly place: string }
  /** Make somebody's rock a part of ours. Who, and what it takes, is in `joins`. */
  | { readonly kind: 'join' }
  /** Get to the harbour, and live through one of the two endings there. */
  | { readonly kind: 'harbour' };

export interface Raid {
  readonly day: number;
  readonly ships: number;
  /** How many buildings each raider fires on before it goes home. */
  readonly volleys: number;
}

export interface ContractDef {
  readonly name: string;
  readonly goal: Goal;
  readonly deadline: number;
  readonly views: readonly NavView[];
  readonly buildings: readonly Kind[];
  /** Chelk raids on Anvil, on days that never change. */
  readonly raids: readonly Raid[];
  /** The day a Chelk ship comes to look, and only looks. */
  readonly flyby?: number;
  /** The day Vex's own gunship goes by. It is only seen. */
  readonly gunship?: number;
  /** The day Odo's boat comes to our dock, and stays. */
  readonly guest?: number;
  /** Its map. Without one there is no belt to see. */
  readonly belt?: BeltPlan;
  /** Special orders, in the order they arrive. */
  readonly orders?: readonly OrderPlan[];
  /** Whether the neighbours also ask for something small whenever it has been quiet for a while. */
  readonly small?: true;
  /** Who makes demands, from which day, and how many days apart. What they ask is in src/story/people.ts. However well we parted, they start with `mostTrust` at most. */
  readonly demands?: { readonly who: Rival; readonly first: number; readonly every: number; readonly mostTrust: number };
  /** Whether rivals at peace with us offer standing deals. */
  readonly deals?: boolean;
  /** Whether an agent can be hired. Where they can, nobody sees a rival's rock before one has been there. */
  readonly agents?: boolean;
  /** Two at war who both want us. Nobody attacks within 8 days of anybody else. */
  readonly sides?: {
    /** How the one we refuse comes for us: the first day, the days between, and the ships. The Elder's are bastions, so fewer do. */
    readonly first: number; readonly every: number; readonly ships: Readonly<Record<'hollum' | 'grund', readonly number[]>>;
    /** The most ships that the Elder sends for what we did to them, besides those. */
    readonly paysBack: number;
    /** How many more ships than usual come up to meet an attack on either. */
    readonly guards: number;
    /** The hits that the walls round each command take before it feels one. */
    readonly walls: Readonly<Record<'hollum' | 'grund', number>>;
  };
  readonly joins?: JoinPlan;
  readonly harbour?: HarbourPlan;
  /** Where the new story goes to the court once the goal is met: what it is stormed with, if it is stormed. */
  readonly storm?: 'ships' | 'missiles';
  /** The most trust that they start with, however well we parted. Whoever was made a friend by a blueprint is one all the same. */
  readonly mostTrust?: Readonly<Partial<Record<Rival, number>>>;
  /** Buildings that cannot be built from the first day, and the day from which they can. */
  readonly later?: Readonly<Partial<Record<Kind, number>>>;
  /** The day head office lends a second rock and a freighter to whoever has never had them. */
  readonly lends?: number;
  /** The piece of the recorder that winning it turns up. */
  readonly plate: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  /** What can be played after it. Two means a choice. */
  readonly next: readonly ContractId[];
  /** Credits from head office on top of the usual, for what this one needs. */
  readonly grant?: number;
  /** Whether it can be played. The game never offers, nor loads, one that is not. */
  readonly ready: boolean;
}

const COLONY: readonly Kind[] = ['mine', 'solar', 'habitat', 'life', 'water', 'refinery', 'vault'];
const GUARDED: readonly Kind[] = [...COLONY, 'popgun', 'turret', 'shield'];
/** The canteen waits for the third contract. In the second, whoever builds one early has no turret in time. */
const ARMED: readonly Kind[] = [...COLONY, 'canteen', 'popgun', 'turret', 'shield'];
/** Where missiles may come down on us. Elsewhere there would be nothing for a catcher to catch. */
const SHELLED: readonly Kind[] = [...COLONY, 'canteen', 'popgun', 'turret', 'catcher', 'shield'];

export const CONTRACTS: Readonly<Record<ContractId, ContractDef>> = {
  '1': {
    name: 'First rock', goal: { kind: 'ship', crates: 240 }, deadline: 100, plate: 1, next: ['2'], ready: true,
    views: ['rock', 'trade'], buildings: COLONY, raids: [], flyby: 70,
  },

  '2': {
    name: 'Company', goal: { kind: 'ship', crates: 240 }, deadline: 120, plate: 2, next: ['3a', '3b'], ready: true,
    views: ['rock', 'trade'], buildings: GUARDED,
    raids: [{ day: 22, ships: 2, volleys: 2 }, { day: 45, ships: 3, volleys: 5 }, { day: 68, ships: 4, volleys: 5 }],
  },

  '3a': {
    name: 'Unclaimed', goal: { kind: 'shipOre', ore: 'nightglass', crates: 20 }, deadline: 130, plate: 3, next: ['4'], ready: true,
    views: ['scan', 'rock', 'trade'], buildings: ARMED, raids: [],
    belt: { rocks: 7, rivals: [{ who: 'hollum', strength: 1 }], missing: 'nightglass', seeker: { who: 'hollum', from: 8, settles: 44 } },
  },

  '3b': {
    name: 'The long haul', goal: { kind: 'orders', orders: 3 }, deadline: 130, plate: 3, next: ['4'], ready: true,
    views: ['rock', 'trade', 'comms'], buildings: ARMED, raids: [],
    // Two rounds of all three buyers, each after the ore they like best. Nobody can fill every one, so somebody is always
    // let down. The first is there from the start, because it decides what to dig.
    orders: [
      { day: 1, who: 'kryll', ore: 'greyline', crates: 20, days: 40 },
      { day: 12, who: 'hollum', ore: 'ember', crates: 24, days: 46 },
      { day: 20, who: 'grund', ore: 'verdite', crates: 24, days: 54 },
      { day: 62, who: 'kryll', ore: 'greyline', crates: 100, days: 58 },
      { day: 66, who: 'hollum', ore: 'ember', crates: 100, days: 58 },
      { day: 75, who: 'grund', ore: 'verdite', crates: 100, days: 54 },
    ],
  },

  '4': {
    name: 'The Magistrate', goal: { kind: 'ship', crates: 320 }, deadline: 140, plate: 4, next: ['5a', '5b'], ready: true,
    views: ['scan', 'rock', 'trade', 'comms'], buildings: ARMED, raids: [],
    demands: { who: 'kryll', first: 10, every: 12, mostTrust: 2 }, deals: true, agents: true, lends: 62,
    orders: [
      { day: 26, who: 'hollum', ore: 'ember', crates: 14, days: 30 },
      { day: 58, who: 'grund', ore: 'verdite', crates: 16, days: 34 },
      { day: 94, who: 'hollum', ore: 'ember', crates: 20, days: 32 },
    ],
    belt: { rocks: 7, rivals: [{ who: 'kryll', strength: 2 }] },
  },

  '5a': {
    name: 'Dry dock', grant: 700, goal: { kind: 'destroyShip', ship: 'Contempt of Court' }, deadline: 150, plate: 5, next: ['6'], ready: true,
    views: ['scan', 'rock', 'fleet', 'trade', 'comms'], buildings: ARMED, raids: [], agents: true,
    belt: { rocks: 8, rivals: [{ who: 'kryll', strength: 3 }] },
  },

  '5b': {
    name: 'Answering fire', grant: 700, goal: { kind: 'barrage', buildings: 6 }, deadline: 150, plate: 5, next: ['6'], ready: true,
    views: ['scan', 'rock', 'trade', 'comms'], buildings: [...SHELLED, 'silo'], raids: [], agents: true,
    belt: { rocks: 8, rivals: [{ who: 'kryll', strength: 3 }] },
  },

  '6': {
    name: 'Crossfire', grant: 1200, goal: { kind: 'breakOrPeace', trust: 4 }, deadline: 150, plate: 6, next: ['7'], ready: true,
    views: ['scan', 'rock', 'fleet', 'trade', 'comms'], buildings: [...ARMED, 'engine', 'silo'], raids: [], agents: true, deals: true,
    later: { engine: 8 }, mostTrust: { kryll: 3, hollum: 2, grund: 2 }, sides: { first: 24, every: 22, ships: { hollum: [2, 2, 3, 3], grund: [1, 1, 1, 2] }, paysBack: 2, guards: 1, walls: { hollum: 16, grund: 8 } },
    belt: { rocks: 9, rivals: [{ who: 'hollum', strength: 3 }, { who: 'grund', strength: 3 }] },
  },

  '7': {
    name: 'Tribunal', grant: 1800, goal: { kind: 'reach', place: 'courthouse' }, deadline: 120, plate: 7, next: [], ready: true,
    views: ['scan', 'rock', 'fleet', 'trade', 'comms'], buildings: [...ARMED, 'engine'], raids: [],
    belt: { rocks: 9, rivals: [{ who: 'kryll', strength: 5, court: true }] },
  },
};

/** The open belt. It has no end of its own: src/game/quick.ts says when it is over. */
export const OPEN_BELT: ContractDef = {
  name: 'Open belt', goal: { kind: 'haulers' }, deadline: Infinity, plate: 1, next: [], ready: true,
  views: ['rock', 'trade'], buildings: ARMED, raids: [],
};

/** The same with the great tide on its way, or here. What holds the rock comes first. */
export const FALLING_BELT: ContractDef = { ...OPEN_BELT, buildings: ['engine', ...OPEN_BELT.buildings] };

// The contracts of the new story, each by itself. One that is still the old one is written so.

const TALE_1: ContractDef = CONTRACTS['1'];

const TALE_2: ContractDef = { ...CONTRACTS['2'], gunship: 52, guest: 70 };

const TALE_3A: ContractDef = CONTRACTS['3a'];

const TALE_3B: ContractDef = CONTRACTS['3b'];

const TALE_4: ContractDef = CONTRACTS['4'];

/** Vex's rock comes first, so that whatever looks for their home finds that, and not the court. One rock more makes room for it. */
const WITH_COURT: BeltPlan = { rocks: 9, rivals: [{ who: 'kryll', strength: 3 }, { who: 'kryll', strength: 1, court: true }] };
const TALE_5A: ContractDef = { ...CONTRACTS['5a'], storm: 'ships', belt: WITH_COURT, small: true };

const TALE_5B: ContractDef = { ...CONTRACTS['5b'], storm: 'missiles', belt: WITH_COURT, small: true };

// Won by bringing the Elder's rock to ours. The harbour comes for that again and again, and will sign nothing until it is done.
const TALE_6: ContractDef = {
  name: 'Crossfire', grant: 1800, goal: { kind: 'join' }, deadline: 110, plate: 6, next: ['7'], ready: true,
  views: ['scan', 'rock', 'fleet', 'trade', 'comms'], buildings: [...ARMED, 'engine'], raids: [], deals: true,
  later: { engine: 8 }, mostTrust: { kryll: 3, hollum: 2, grund: 2 },
  joins: { who: 'grund', trust: 4, held: 3, engines: 2, against: { who: 'hollum', first: 24, every: 18, ships: [2, 3, 4, 5, 6] } },
  small: true,
  orders: [
    { day: 12, who: 'grund', ore: 'greyline', crates: 26, days: 26 },
    { day: 36, who: 'grund', ore: 'verdite', crates: 26, days: 26 },
    { day: 60, who: 'grund', ore: 'ember', crates: 26, days: 26 },
    { day: 80, who: 'grund', ore: 'verdite', crates: 26, days: 26 },
  ],
  belt: { rocks: 9, rivals: [{ who: 'hollum', strength: 3 }, { who: 'grund', strength: 3, away: 55 }] },
};

// It can be begun by a test, and nothing leads to it before it can be played to its end.
const TALE_7: ContractDef = {
  name: 'The harbour', grant: 1800, goal: { kind: 'harbour' }, deadline: 120, plate: 7, next: [], ready: true,
  views: ['scan', 'rock', 'fleet', 'trade', 'comms'], buildings: [...ARMED, 'engine'], raids: [], deals: true,
  harbour: { against: { who: 'hollum', first: 16, every: 17 }, ships: [[2, 2, 3, 4, 4], [2, 3, 4, 5, 5], [3, 4, 5, 6, 6]], gives: [4, 40, 76] },
  small: true,
  belt: { rocks: 9, rivals: [{ who: 'hollum', strength: 5, away: 80, dock: true }, { who: 'kryll', strength: 3 }] },
};

const TALE_CONTRACTS: typeof CONTRACTS = { '1': TALE_1, '2': TALE_2, '3a': TALE_3A, '3b': TALE_3B, '4': TALE_4, '5a': TALE_5A, '5b': TALE_5B, '6': TALE_6, '7': TALE_7 };
/** The contracts of the story that is being played. Whoever wants to know anything of one asks here. */
export const contractsOf = (tale: Tale | null): typeof CONTRACTS => (tale === null ? CONTRACTS : TALE_CONTRACTS);
/** What can really be played after a contract. */
export const nextContracts = (id: ContractId, tale: Tale | null): readonly ContractId[] => contractsOf(tale)[id].next.filter((next) => contractsOf(tale)[next].ready);
