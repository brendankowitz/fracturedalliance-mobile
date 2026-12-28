import { dealSite } from './board';
import { START } from './content';
import { contractsOf, type ContractId } from './contracts';
import { crisis } from './crisis';
import { joining } from './joining';
import { PLAIN, rulesFor, type Setup } from './rules';
import { each, newColony, type GameState } from './state';
import { SYSTEMS } from './systems';
import { furnish } from './owned';

export function newGame(contract: ContractId, seed: number, setup: Setup = PLAIN, mode: GameState['mode'] = 'contract'): GameState {
  const rules = rulesFor(setup);
  // Each system adds its own slice, straight away.
  const state = {
    version: 2, mode, contract, seed, tale: setup.tale, captain: setup.captain, condition: setup.condition, rules, rng: (seed ^ 0x5eed) >>> 0, tick: 0, nextId: 2, credits: rules.startCredits + (mode === 'contract' ? contractsOf(setup.tale)[contract].grant ?? 0 : 0),
    shipped: 0, shippedOf: each(() => 0), prices: each(() => ({ level: 1, history: [1] })), loan: { taken: false, owed: 0 }, tab: 0, crewUnpaid: false,
    rocks: [newColony(0, 'us', dealSite(seed, rules), START.people, 1)], result: null,
  } as unknown as GameState;
  // The others ask what can be built here, and that depends on the crisis and on what lies beside us.
  crisis.start(state);
  joining.start(state);
  for (const system of SYSTEMS) system.start(state);
  if (setup.shape !== null) state.quick.shape = setup.shape;
  state.quick.scenario = setup.scenario;
  if (setup.scenario === 'owned') furnish(state);
  if (setup.carry !== null) for (const system of SYSTEMS) system.carryIn?.(state, setup.carry);
  return state;
}
