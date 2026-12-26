/**
 * The way into the new story while no menu leads there: `?tale` begins it, or goes on with it, and `?tale=6` begins at that
 * contract. What came before can be given as well: `&vex=stormed`, `&elder=pushed`, `&burned=1,3`. Whatever is not said
 * was asked for, and kept. It has a save of its own, so the player's is never touched.
 */
import { contractsOf, type ContractId } from '@game/contracts';
import { mendTale, NEW_TALE } from '@game/tale';
import { isContract } from './check';
import { browserStore, captainsFor, newProfile, parseProfile, taleStore, type Profile, type ProfileStore } from './profile';

/** The contracts won on the way to one, by the first of every two roads. The second is taken where that is the only way there. */
function wayTo(contract: ContractId): readonly ContractId[] {
  const before = (Object.keys(contractsOf(NEW_TALE)) as ContractId[]).find((id) => contractsOf(NEW_TALE)[id].next.includes(contract));
  return before === undefined ? [] : [...wayTo(before), before];
}

/** A charter that has got as far as the address says. */
export function taleFrom(address: URLSearchParams, seed: number): Profile {
  const contract = address.get('tale'), fresh: Profile = { ...newProfile(seed), tale: NEW_TALE };
  if (!isContract(contract, NEW_TALE)) return fresh;
  const path = wayTo(contract), past = (stage: number): boolean => path.some((id) => Number.parseInt(id) === stage);
  const burned = (address.get('burned') ?? '').split(',').map(Number).filter((n) => past(n)), kept = [1, 2, 3, 4].filter((n) => past(n) && !burned.includes(n));
  const tale = mendTale({ kept, burned, vex: past(5) ? address.get('vex') ?? 'asked' : null, elder: past(6) ? address.get('elder') ?? 'asked' : null });
  return {
    ...fresh, tale, contract, path, taleBest: Object.fromEntries(path.map((id) => [id, contractsOf(NEW_TALE)[id].deadline])), attempts: path.length, captain: captainsFor(seed)[0] ?? null, plans: past(2) ? ['turret'] : [],
    joined: tale.elder === null ? null : { who: 'grund', how: tale.elder },
  };
}

/** Where this window keeps its save. */
export function storeFor(search: string, seed: number): ProfileStore {
  const address = new URLSearchParams(search), asked = address.get('tale');
  if (asked === null) return browserStore;
  if (asked !== '' || parseProfile(taleStore.read()) === null) taleStore.write(JSON.stringify(taleFrom(address, seed)));
  return taleStore;
}
