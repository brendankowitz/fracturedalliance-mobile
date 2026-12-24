/** Whole charters: one contract after another by somebody sensible, with all that each leaves for the next. */
import { homes } from '@game/belt';
import type { ContractId } from '@game/contracts';
import { hasDock } from '@game/fleet';
import { RIVALS } from '@game/relations';
import { apply } from '@game/step';
import { dayOf, type GameState } from '@game/state';
import { blueprintsFor, captainsFor, choicesOf, choose, deal, newCharter, newProfile, pick, settle, type Profile } from '@progress/profile';
import { admiral, COLONY, SILOS, strategist, type Order } from './captain';
import { FILLER, GOOD_TURRETS, MIX, answerCalls, makeUp, talker, tendSecond } from './people';
import { BALANCED, GUARDED, play, sellAll, type Manner } from './player';
import { SENSIBLE, settle as settler } from './settler';

const RACKED: Order = ['fighter', ['gun', 'rack']];
/** Fights the war, answers whoever calls, and signs every truce there is. */
export function warrior(state: GameState): Manner {
  const fights = hasDock(state) ? admiral([RACKED, RACKED, RACKED, RACKED, RACKED], { after: 9 }) : strategist();
  return {
    adapts: true,
    manage(now) {
      fights(now);
      answerCalls(now, []);
      const saved = makeUp(now);
      for (const who of RIVALS) apply(now, { type: 'truce', who });
      sellAll(now, saved);
      if (homes(now).length > 1) tendSecond(now);
    },
  };
}

function playOut(state: GameState): void {
  const { contract } = state;
  if (contract === '3a') { settler(state, SENSIBLE); return; }
  if (contract === '4') {
    const talks = talker(MIX, true);
    play(state, GOOD_TURRETS, 0.5, true, Infinity, { ...talks, manage(now) { talks.manage(now); tendSecond(now); } });
  } else if (contract === '3b') play(state, BALANCED, 0.5, true, Infinity, FILLER);
  else if (contract === '5a' || contract === '5b') play(state, contract === '5a' ? COLONY : SILOS, 0.5, true, Infinity, warrior(state));
  else play(state, contract === '1' ? BALANCED : GUARDED, 0.5, true, Infinity, { manage: sellAll, adapts: true });
}

export interface Leg { readonly contract: ContractId; readonly won: boolean; readonly day: number; readonly state: GameState }
/** Plays a contract until it is won, and picks a blueprint. Whoever loses it `most` times is let through no further. */
function win(from: Profile, legs: Leg[], most: number): Profile | null {
  let profile = from;
  for (let n = 0; n < most; n += 1) {
    const state = deal(profile);
    playOut(state);
    legs.push({ contract: state.contract, won: state.result === 'won', day: dayOf(state), state });
    profile = settle(profile, state);
    if (state.result !== 'won') continue;
    const [id] = blueprintsFor(profile);
    return id === undefined ? profile : pick(profile, id, 'grund');
  }
  return null;
}
/** Up to and with contract 4. Null when somebody sensible got stuck on the way. */
export function untilWar(seed: number, third: ContractId, legs: Leg[] = []): Profile | null {
  let profile: Profile | null = newCharter(newProfile(seed), seed, captainsFor(seed)[0] ?? null);
  while (profile !== null && !profile.path.includes('4')) {
    if (choicesOf(profile).length > 0) profile = choose(profile, third);
    profile = win(profile, legs, 6);
  }
  return profile;
}
/** The first try at one of the two contracts of the war. */
export function goToWar(profile: Profile, contract: ContractId): Leg {
  const legs: Leg[] = [];
  win(choose(profile, contract), legs, 1);
  const [leg] = legs;
  if (leg === undefined) throw new Error('Nothing was played');
  return leg;
}
