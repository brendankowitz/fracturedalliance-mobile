/**
 * The numbers that a captain, a blueprint, a local condition or harder terms can change. They are worked out once, when
 * a game starts, and kept in its state. The rest of the game reads `state.rules` and never asks who the captain is.
 */
import type { CaptainId } from '../story/captains';
import type { Rival } from '../story/types';
import type { Carry } from './carry';
import type { ShapeId } from './shapes';
import type { Tale } from './tale';
import { BUILDINGS, HAULER, NOISY_HOUSING, RAID_WARNING_DAYS, REPAIR, SOLAR_POWER, START, SUPPLY } from './content';

export const STANDARD = {
  // Money
  startCredits: START.credits as number,
  /** What buildings cost, as a share of their price. */
  buildCost: 1,
  repairCost: REPAIR as number,
  /** The share of its price that a destroyed building pays back. */
  payback: 0,
  /** Every so many crates, one goes to Helion unpaid. 0 for never. */
  unpaidEvery: 0,

  // The colony
  seats: HAULER.seats as number,
  airSupply: SUPPLY as number,
  waterSupply: SUPPLY as number,
  /** Waterworks run on any ground. */
  waterAnywhere: false,
  noisyHousing: NOISY_HOUSING as number,
  solarPower: SOLAR_POWER as number,
  habitatPower: BUILDINGS.habitat.power,
  haulerEvery: HAULER.every as number,
  haulerStays: HAULER.stays as number,
  /** Ice seams on a rock beyond the usual two. */
  moreIce: 0,

  /** For how many days a red alert halves the rent. */
  alertRentDays: 0,
  /** A festival crowd, which pays more when it is comfortable, and less when it is not. */
  fussy: false,
  /** For how many days a mine digs double before its seam runs dry. 0 for the usual mine. */
  richDays: 0,
  /** Seams of the dearer ores on a rock, beyond the usual. */
  moreOre: 0,

  // Trade
  /** What the hauler pays, as a share of the usual. */
  haulerPays: 1,
  /** Odo buys at any time, for less than the hauler pays. */
  sellToOdo: false,
  /** For how many days prices are high, before they fall below the usual. */
  rushDays: 0,
  /** How many days prices take to go up, down and back again. 0 when they only drift. */
  tideDays: 0,

  // Raids
  raidWarningDays: RAID_WARNING_DAYS,
  /** Then they need no power. */
  turretsNeedAlert: false,
  /** Any hit on one of our buildings destroys it. */
  fragile: false,
  /** Crates left by every raider shot down over a rock of ours. */
  salvage: 0,
  /** Raiders go for habitats, and not for vaults. */
  vaultsHidden: false,
  /** How fast our ships fly, as a share of the usual. */
  shipSpeed: 1,
  /** How much they can take, as a share of the usual. */
  shipHull: 1,
  /** How often racks fire in one battle. */
  rackVolleys: 1,

  // Silos
  /** How many warheads each holds. */
  siloHolds: 6,
  /** Scatter missiles come down on twice as many places. */
  scatterSplits: false,
  /** Whether we may throw burners. */
  burners: true,

  /** How fast Anvil flies, as a share of the usual. */
  engineSpeed: 1,
  /** One free engine, which burns no ember. */
  freeEngine: false,

  // What rivals think of us when a charter starts
  trustKryll: 1,
  trustHollum: 2,
  trustGrund: 2,
  /** Whatever happened before, every contract starts with at least this much. */
  leastHollum: 0,
  leastGrund: 0,

  /** As a share of the contract's own. */
  deadline: 1,

  // Nothing reads these yet. Each is for the system that will need it.
  scannedRocks: 0,
  minefield: false,
  noPausing: false,
};
export type Rules = Readonly<typeof STANDARD>;
type Change = (rules: typeof STANDARD) => void;

const CAPTAINS: Readonly<Record<CaptainId, Change>> = {
  racer: (r) => { r.shipSpeed *= 1.25; r.engineSpeed *= 1.25; r.repairCost *= 1.5; },
  union: (r) => { r.seats = 9; r.alertRentDays = 10; },
  smuggler: (r) => { r.sellToOdo = true; r.trustKryll = 0; },
  botanist: (r) => { r.airSupply = 18; r.burners = false; },
  cartographer: (r) => { r.scannedRocks = 3; r.startCredits -= 200; },
  debtor: (r) => { r.startCredits += 600; r.unpaidEvery = 10; },
};

export const CAPTAIN_IDS = Object.keys(CAPTAINS) as readonly CaptainId[];

export type BlueprintId = 'split' | 'hungry' | 'cold' | 'veins' | 'paper' | 'loud' | 'hold' | 'wells' | 'friends' | 'salvage' | 'glass' | 'buried' | 'insured';
const BLUEPRINTS: Readonly<Record<BlueprintId, Change>> = {
  split: (r) => { r.scatterSplits = true; r.siloHolds = 4; },
  hungry: (r) => { r.turretsNeedAlert = true; },
  cold: (r) => { r.freeEngine = true; },
  veins: (r) => { r.richDays = 40; },
  paper: (r) => { r.buildCost /= 2; r.fragile = true; },
  loud: (r) => { r.noisyHousing = 6; r.raidWarningDays /= 2; },
  hold: (r) => { r.haulerStays = 10; r.haulerEvery = 18; },
  wells: (r) => { r.waterAnywhere = true; r.waterSupply = 8; },
  // Who the friend is comes with the setup.
  friends: () => undefined,
  salvage: (r) => { r.salvage += 3; },
  glass: (r) => { r.rackVolleys = 2; r.shipHull /= 2; },
  buried: (r) => { r.vaultsHidden = true; },
  insured: (r) => { r.payback = 1.5; },
};

export const BLUEPRINT_IDS = Object.keys(BLUEPRINTS) as readonly BlueprintId[];

export type ConditionId = 'dust' | 'frost' | 'rush' | 'minefield' | 'festival';
const CONDITIONS: Readonly<Record<ConditionId, Change>> = {
  dust: (r) => { r.solarPower = 3; r.raidWarningDays /= 2; },
  frost: (r) => { r.moreIce = 4; r.habitatPower *= 2; },
  rush: (r) => { r.rushDays = 60; },
  minefield: (r) => { r.minefield = true; },
  festival: (r) => { r.seats *= 2; r.fussy = true; },
};

export const CONDITION_IDS = Object.keys(CONDITIONS) as readonly ConditionId[];

/** What each shape changes in the open belt. When raids come there is in quick.ts. */
const BELTS: Readonly<Record<ShapeId, Change>> = {
  ring: () => undefined,
  clusters: () => undefined,
  drift: (r) => { r.haulerEvery = 12; r.haulerStays = 5; },
  core: (r) => { r.moreOre = 3; },
  wrecks: (r) => { r.salvage += 2; },
  orbit: (r) => { r.tideDays = 48; },
};
/** The open belt's own: a quicker hauler, and crates aboard every raider. */
const openBelt: Change = (r) => { r.haulerEvery = 10; r.haulerStays = 4; r.salvage += 5; };

export type Scenario = 'patches' | 'owned';
export const SCENARIOS: Readonly<Record<Scenario, Change>> = {
  // Nobody brings people but the Hollum, and seams run dry, so that it matters who fills them up again.
  patches: (r) => { r.seats = 0; r.sellToOdo = true; r.richDays = 45; },
  owned: (r) => { r.seats = 0; r.haulerPays = 2; r.startCredits = 3000; },
};

export type TermId = 'short' | 'noPausing';
const TERMS: Readonly<Record<TermId, Change>> = {
  short: (r) => { r.deadline = 0.8; },
  noPausing: (r) => { r.noPausing = true; },
};

/** Everything that makes one game's rules differ from another's. */
export interface Setup {
  readonly captain: CaptainId | null;
  readonly blueprints: readonly BlueprintId[];
  /** Whom the blueprint "Old friends" was used on. Never Vex. */
  readonly friend: Exclude<Rival, 'kryll'> | null;
  readonly condition: ConditionId | null;
  readonly terms: readonly TermId[];
  /** Only in the open belt. */
  readonly shape: ShapeId | null;
  /** One of the two belts after the new story, each with rules of its own. */
  readonly scenario: Scenario | null;
  /** What the contracts before this one left behind. It changes no rule: each system takes its own part. */
  readonly carry: Carry | null;
  /** What is settled so far in the new story, or null for the old one. It changes no rule either. */
  readonly tale: Tale | null;
}
export const PLAIN: Setup = { captain: null, blueprints: [], friend: null, condition: null, terms: [], shape: null, scenario: null, carry: null, tale: null };

export function rulesFor(setup: Setup): Rules {
  const rules = { ...STANDARD };
  if (setup.captain !== null) CAPTAINS[setup.captain](rules);
  for (const id of setup.blueprints) BLUEPRINTS[id](rules);
  if (setup.friend === 'hollum') rules.leastHollum = 3;
  if (setup.friend === 'grund') rules.leastGrund = 3;
  if (setup.condition !== null) CONDITIONS[setup.condition](rules);
  if (setup.shape !== null) { openBelt(rules); BELTS[setup.shape](rules); }
  if (setup.scenario !== null) SCENARIOS[setup.scenario](rules);
  for (const id of setup.terms) TERMS[id](rules);
  return rules;
}
