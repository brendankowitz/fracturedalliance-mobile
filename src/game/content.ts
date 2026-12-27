/** What things cost, need and do. Every number here is balance, and nothing else in the game repeats one. */

export const ORES = ['greyline', 'ember', 'verdite', 'nightglass'] as const;
export type Ore = (typeof ORES)[number];
export type Seam = Ore | 'ice';

export const KINDS = ['command', 'mine', 'solar', 'habitat', 'life', 'water', 'refinery', 'vault', 'canteen', 'popgun', 'turret', 'catcher', 'shield', 'silo', 'engine'] as const;
export type Kind = (typeof KINDS)[number];

export interface BuildingDef {
  readonly name: string;
  readonly cost: number;
  readonly power: number;
  readonly workers: number;
  readonly rule: string;
}

export const BUILDINGS: Readonly<Record<Kind, BuildingDef>> = {
  command: { name: 'Command', cost: 0, power: 0, workers: 0, rule: 'Runs the colony. Lose it and you lose the contract.' },
  mine: { name: 'Mine', cost: 260, power: 2, workers: 2, rule: 'Digs 1 crate a day. Needs an ore seam.' },
  solar: { name: 'Solar', cost: 140, power: 0, workers: 0, rule: 'Makes 4 power.' },
  habitat: { name: 'Habitat', cost: 220, power: 1, workers: 0, rule: 'Houses 6 people. Only 3 beside a mine or refinery.' },
  life: { name: 'Life dome', cost: 260, power: 1, workers: 0, rule: 'Makes air for 12 people.' },
  water: { name: 'Waterworks', cost: 240, power: 1, workers: 0, rule: 'Makes water for 12 people. Needs ice.' },
  refinery: { name: 'Refinery', cost: 420, power: 3, workers: 2, rule: 'Doubles up to 2 mines that it touches.' },
  vault: { name: 'Vault', cost: 180, power: 0, workers: 0, rule: 'Stores 20 more crates. Raiders go for it first.' },
  canteen: { name: 'Canteen', cost: 200, power: 1, workers: 1, rule: 'Earns 3 a day from each of 2 quiet habitats that it touches.' },
  popgun: { name: 'Pop gun', cost: 150, power: 1, workers: 1, rule: 'Shoots ships and missiles, slowly.' },
  turret: { name: 'Twin turret', cost: 300, power: 2, workers: 1, rule: 'Shoots ships and missiles, twice as fast as a pop gun.' },
  catcher: { name: 'Missile catcher', cost: 260, power: 2, workers: 1, rule: 'Shoots down missiles, very fast. No use against ships.' },
  shield: { name: 'Shield', cost: 450, power: 3, workers: 0, rule: 'Takes hits for the 8 cells around it.' },
  engine: { name: 'Engine', cost: 600, power: 2, workers: 1, rule: 'Moves the rock. Burns 1 ember a day.' },
  silo: { name: 'Silo', cost: 420, power: 2, workers: 1, rule: 'Holds 6 warheads.' },
};

/** What an engine costs in the open belt, where it only has to hold us for as long as the great tide lasts. */
export const SMALL_ENGINE = 150;

export const TICKS_PER_SECOND = 30;
export const SECONDS_PER_DAY = 6;
export const DAY = TICKS_PER_SECOND * SECONDS_PER_DAY;

export const START = { credits: 1000, people: 4 } as const;
export const COMMAND = { power: 4, housing: 4, air: 8, water: 8, store: 12 } as const;
export const SOLAR_POWER = 4;
export const HOUSING = 6;
export const NOISY_HOUSING = 3;
export const SUPPLY = 12;
export const VAULT_STORE = 20;
export const REFINERY_REACH = 2;
/** How many habitats eat in one canteen, and what each of them spends there a day. People who live beside machines stay in. */
export const CANTEEN = { reach: 2, spends: 3 } as const;
export const BUILD_TICKS = DAY;

/** What each person pays a day, crowded or comfortable, and what a festival crowd does. */
export const RENT = { usual: { crowded: 1, comfortable: 2 }, festival: { crowded: 0.5, comfortable: 3 } } as const;
export const UPKEEP = 1;
export const COMFORT = 2;
export const REPAIR = 90;
export const TANK = { cost: 60, people: 12, days: 12 } as const;
export const LOAN = { credits: 300, crates: 15, below: 100 } as const;
/** Upkeep that could not be paid is written up by Helion, up to `most`, and taken from what is earned later, never more than this share of it. Once it is full the crew goes unpaid, until it is down to `paid`. */
export const TAB = { most: 60, share: 0.5, paid: 30 } as const;
export const RESERVE_DAYS = 5;

export const HAULER = { first: 8, every: 12, stays: 5, seats: 6 } as const;

export interface OreDef {
  readonly name: string;
  readonly price: number;
  /** How far the price wanders in a day, as a share of itself. */
  readonly drift: number;
}
export const ORE: Readonly<Record<Ore, OreDef>> = {
  greyline: { name: 'Greyline', price: 9, drift: 0.02 },
  ember: { name: 'Ember', price: 13, drift: 0.04 },
  verdite: { name: 'Verdite', price: 18, drift: 0.08 },
  nightglass: { name: 'Nightglass', price: 35, drift: 0.05 },
};
/** What one sale does to a price, and how fast it comes back. */
export const SALE_DROP = 0.985;
export const PRICE_RETURN = 0.08;
/** What Odo pays for a crate, and asks for one, as a share of its price today, and how many he has to sell for each hauler. */
export const ODO = { pays: 0.7, asks: 2.2, stock: 15, lot: 5 } as const;
/** A deep drill in a mine: what the first costs, how much more each one after it, and the crates it adds a day. */
export const DRILL = { cost: 250, more: 100, crates: 1 } as const;
/** What an ore rush does to prices while it lasts, and after it. */
export const RUSH = { high: 1.4, low: 0.8 } as const;
/** How far prices go up and down with the slow orbit. */
export const TIDE = 0.4;

export const SHIELD = { hits: 3, restDays: 5 } as const;
export const RAID_WARNING_DAYS = 3.4;
