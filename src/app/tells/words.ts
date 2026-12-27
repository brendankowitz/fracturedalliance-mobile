/** Small pieces that several systems' lines are made of. */
import { DAY } from '@game/content';
import type { Colony, GameState } from '@game/state';
import type { TurretKind } from '@game/turrets';

export const days = (ticks: number): string => { const n = Math.max(1, Math.ceil(ticks / DAY)); return `${n} ${n === 1 ? 'day' : 'days'}`; };
const GUNS: Readonly<Record<TurretKind, readonly [string, string]>> = { popgun: ['pop gun', 'pop guns'], turret: ['twin turret', 'twin turrets'], catcher: ['catcher', 'catchers'] };
/** What shoots from the ground of a rock, kind by kind. */
export function guns({ buildings }: Pick<Colony, 'buildings'>): string {
  const all = (Object.keys(GUNS) as TurretKind[]).flatMap((kind) => { const n = buildings.filter((b) => b.kind === kind).length; return n === 0 ? [] : [`${n} ${GUNS[kind][n === 1 ? 0 : 1]}`]; });
  return all.length === 0 ? 'no turrets' : all.join(', ').replace(/, ([^,]*)$/, ' and $1');
}
/** What lands here. In one of the belts after the new story no hauler comes. */
export const lander = ({ quick }: GameState): string => (quick.scenario === 'patches' ? 'ship' : 'hauler');
/** Whose tab upkeep goes on, when it cannot be paid. Helion has no say after the new story. */
export const theTab = ({ quick }: GameState): string => (quick.scenario === null ? 'Helion’s tab' : 'the tab');
export const people = (n: number): string => `${n} ${n === 1 ? 'person has' : 'people have'}`;
