/**
 * The way into the new story while no menu leads there: `?tale` begins it, or goes on with it, and `?tale=6` begins at that
 * contract. What came before can be given as well: `&vex=stormed`, `&elder=pushed`, `&burned=1,3`. Whatever is not said
 * was asked for, and kept, and the way there leads by 3a and 5a unless it says `&by=3b,5b`. It has a save of its own, so the player's is never touched.
 */
import { contractsOf, type ContractId } from '@game/contracts';
import { mendJoined } from '@game/joining';
import { mendTale, NEW_TALE } from '@game/tale';
import { isContract } from './check';
import { browserStore, captainsFor, FETCHED, isNewer, newProfile, parseProfile, SOS_HEARD, taleStore, type Profile, type ProfileStore } from './profile';

/** The contracts won on the way to one, by the first of every two roads unless the other is asked for. */
function wayTo(contract: ContractId, by: readonly string[]): readonly ContractId[] {
  const roads = (Object.keys(contractsOf(NEW_TALE)) as ContractId[]).filter((id) => contractsOf(NEW_TALE)[id].next.includes(contract)), before = roads.find((id) => by.includes(id)) ?? roads[0];
  return before === undefined ? [] : [...wayTo(before, by), before];
}

/** A charter that has got as far as the address says. */
export function taleFrom(address: URLSearchParams, seed: number): Profile {
  const contract = address.get('tale'), fresh: Profile = { ...newProfile(seed), tale: NEW_TALE };
  if (!isContract(contract, NEW_TALE)) return fresh;
  const path = wayTo(contract, (address.get('by') ?? '').split(',')), past = (stage: number): boolean => path.some((id) => Number.parseInt(id) === stage);
  const burned = (address.get('burned') ?? '').split(',').map(Number).filter((n) => past(n)), kept = [1, 2, 3, 4].filter((n) => past(n) && !burned.includes(n));
  const tale = mendTale({ kept, burned, vex: past(5) ? address.get('vex') ?? 'asked' : null, elder: past(6) ? address.get('elder') ?? 'asked' : null });
  return {
    ...fresh, tale, contract, path, taleBest: Object.fromEntries(path.map((id) => [id, contractsOf(NEW_TALE)[id].deadline])), attempts: path.length, captain: captainsFor(seed)[0] ?? null, plans: past(2) ? ['turret'] : [],
    joined: mendJoined(null, tale),
    // Odo was fetched in the third.
    heard: past(3) ? [SOS_HEARD, FETCHED] : [],
  };
}

/** Where this window keeps its save. */
export function storeFor(search: string, seed: number): ProfileStore {
  const address = new URLSearchParams(search), asked = address.get('tale');
  if (asked === null) return browserStore;
  // One from a later game is not ours to begin again.
  if (isNewer(taleStore.read())) return taleStore;
  if (asked !== '' || parseProfile(taleStore.read()) === null) taleStore.write(JSON.stringify(taleFrom(address, seed)));
  return taleStore;
}

/** The address to stay at, so that loading the page again goes on with what was begun, and does not begin it again. Null when it can stay as it is. */
export function onward(search: string): string | null {
  const address = new URLSearchParams(search);
  if ((address.get('tale') ?? '') === '') return null;
  for (const name of ['by', 'burned', 'vex', 'elder']) address.delete(name);
  address.set('tale', '');
  return `?${address.toString()}`;
}
