/** Everything that shoots from the ground. All that tells one kind from another is in this table, for the rules and for the picture alike. */
import { TICKS_PER_SECOND, type Kind } from './content';
import type { Building, GameState } from './state';

/** The end of a barrel, in points of the board: how far ahead of the middle, how far to its right, and how high above the ground. As far as tools/models/buildings.py has them. */
export interface Muzzle { readonly ahead: number; readonly side: number; readonly high: number }
export interface TurretStats {
  /** What its plans cost, once in a charter. Nobody needs any for one that has none. */
  readonly plans: number;
  /** Its barrels fire in turn. */
  readonly muzzles: readonly [Muzzle, ...Muzzle[]];
  /** Radians a tick, and how far off its barrels may be when it fires. */
  readonly turn: number;
  readonly aim: number;
  /** Ticks between two rounds, and half as many on red alert. */
  readonly every: number;
  /** What a round does to a ship. Nothing at all means that it never shoots at one. */
  readonly damage: number;
  /** The same for a missile, which is over the rock for two seconds and no more. */
  readonly missiles: number;
  /** What the gunship feels of a round, as a share, by act. Its belly is all plate, and for the last act far thicker, so it takes ships to finish it. */
  readonly belly: readonly number[];
}

const PER_TICK = 1 / TICKS_PER_SECOND;
/** They reach the whole sky, so what tells one kind from another is never distance. */
export const TURRETS = {
  popgun: {
    plans: 0,
    muzzles: [{ ahead: 24.4, side: 0, high: 23.6 }],
    turn: 3 * PER_TICK, aim: 0.12, every: 44, damage: 1, missiles: 3, belly: [0.15, 0.15, 0.005],
  },
  turret: {
    plans: 300,
    muzzles: [{ ahead: 30.9, side: 5, high: 25.8 }, { ahead: 30.9, side: -5, high: 25.8 }],
    turn: 4 * PER_TICK, aim: 0.12, every: 22, damage: 1, missiles: 3, belly: [0.3, 0.3, 0.01],
  },
  // Its two bundles of barrels are far to either side of it.
  catcher: {
    plans: 250,
    muzzles: [{ ahead: 8.2, side: 17.4, high: 17.8 }, { ahead: 8.2, side: -17.4, high: 17.8 }],
    turn: 9 * PER_TICK, aim: 0.12, every: 5, damage: 0, missiles: 1, belly: [0, 0, 0],
  },
} as const satisfies Partial<Record<Kind, TurretStats>>;
export type TurretKind = keyof typeof TURRETS;

/** What a kind of building does as a turret. Undefined when it is not one. */
export const turretStats = (kind: Kind): TurretStats | undefined => (TURRETS as Partial<Record<Kind, TurretStats>>)[kind];
export const isTurret = ({ kind }: Pick<Building, 'kind'>): boolean => kind in TURRETS;
/** Whether it is any use against ships. */
export const shootsShips = ({ kind }: Pick<Building, 'kind'>): boolean => (turretStats(kind)?.damage ?? 0) > 0;
/** The kinds that cannot be built without their plans. */
export const PLANNED = (Object.keys(TURRETS) as TurretKind[]).filter((kind) => TURRETS[kind].plans > 0);
export const plansCost = (kind: Kind): number => turretStats(kind)?.plans ?? 0;
/** Whether one may go up here, as far as its plans go. A present from Helion comes with its own. */
export const hasPlans = ({ plans, quick }: GameState, kind: Kind): boolean => plansCost(kind) === 0 || plans.owned.includes(kind) || quick.free.includes(kind);
/** The barrel that fired last. */
export const barrelOf = ({ muzzles }: TurretStats, turret: Building): Muzzle => muzzles[(turret.hits + 1) % muzzles.length] ?? muzzles[0];
