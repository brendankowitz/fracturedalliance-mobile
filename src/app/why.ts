/** Why a contract was lost, in one sentence: only what the state shows for certain at the end, and nothing when it shows no more than what is known already. */
import { homes } from '@game/belt';
import { digging, oreUnder, stored, storeSize } from '@game/colony';
import { ORE, VAULT_STORE } from '@game/content';
import { goalOf } from '@game/goal';
import { contractOf, deadlineOf, underAttack, type GameState } from '@game/state';
import { isTurret, shootsShips } from '@game/turrets';

const crates = (n: number): string => `${n} ${n === 1 ? 'crate' : 'crates'}`;

function whyCommand(state: GameState): string | null {
  const [anvil] = state.rocks, { buildings, missiles, alert } = anvil, ships = underAttack(anvil);
  // Our own rock can break it as well, in a crash.
  if (!ships && !missiles.some(({ side }) => side !== 'us')) return null;
  if (!buildings.some((b) => b.on && (ships ? shootsShips(b) : isTurret(b)))) return 'In the end no turret was working to shoot back.';
  return alert ? null : 'The red alert was off. With it on, turrets fire twice as fast.';
}
function whyLate(state: GameState): string | null {
  const { goal } = contractOf(state), { done, of } = goalOf(state), [anvil] = state.rocks, left = of - done;
  if (goal.kind !== 'ship' && goal.kind !== 'shipOre') return null;
  const here = goal.kind === 'ship' ? stored(anvil) : anvil.stores[goal.ore];
  if (here >= left) return `${left === 1 ? 'The last crate was' : `The last ${left} crates were`} in the store, waiting for a hauler.`;
  if (goal.kind === 'shipOre') return homes(state).some((home) => home.buildings.some(({ kind, cell }) => kind === 'mine' && oreUnder(home, cell) === goal.ore)) ? null : `No mine of ours was digging ${ORE[goal.ore].name.toLowerCase()}.`;
  if (stored(anvil) >= storeSize(anvil)) return `The store was full, so the mines stood still. A vault holds ${VAULT_STORE} more.`;
  const dug = homes(state).reduce((sum, home) => sum + digging(state, home), 0), needs = Math.ceil((of / deadlineOf(state)) * 10) / 10;
  return dug === 0 || dug >= needs ? null : `At the end the mines dug ${crates(dug)} a day. It takes ${needs}, from the first day on.`;
}
export const whyLost = (state: GameState, reason: 'late' | 'command' | 'gaveUp'): string | null => (reason === 'command' ? whyCommand(state) : reason === 'late' ? whyLate(state) : null);
