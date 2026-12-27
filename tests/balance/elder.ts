/** Contract 6 of the new story, by both roads: one who asks the Elder, and one who pushes, each with a steady hand and a careless one. */
import { crossing, HOT, SIDE } from '@game/approach';
import { ENGINE_CELLS } from '@game/board';
import { ORES, type Kind, type Ore } from '@game/content';
import { joinLacks } from '@game/joining';
import { burnsADay, enginesOn, flightPlan } from '@game/move';
import { GIFT, homeOf } from '@game/relations';
import { dayOf, underAttack, type GameState, type Rival } from '@game/state';
import { apply } from '@game/step';
import { hauler } from '@game/trade';
import { taleFrom } from '@progress/address';
import { deal } from '@progress/profile';
import { NO_CHARTER, toCall } from '../../src/app/story/call';
import { contract6 } from '../../src/app/story/tale/contract-6';
import { CONTRACT_6 } from '../../src/story/tale/contract-6';
import { isFor } from '../../src/story/tale/types';
import { mason } from './captain';
import type { Hand } from './crossfire';
import { play, type Played } from './player';

export const WAYS = ['asked', 'pushed'] as const;
export type Way = (typeof WAYS)[number];

export const LIKED = { kryll: 3, hollum: 3, grund: 3 }, DISLIKED = { kryll: 1, hollum: 0, grund: 0 };
/** By the way that is lent a ship. */
const PATH = ['1', '2', '3a', '4', '5b', '6'];
/** The contract as it begins for somebody who has asked Vex, and parted from the others like this. */
export function begin(seed: number, trust: Readonly<Record<Rival, number>>): GameState {
  const state = deal({ ...taleFrom(new URLSearchParams('tale=6&by=3a,5b'), seed), captain: null, trust });
  state.plans.owned = ['turret'];
  return state;
}

/** The last minute: a steady hand keeps to the line, lets every boat by and rests the seam. A careless one leans on whatever there is. */
export function steer(state: GameState, hand: Hand): void {
  const { run } = state.joining;
  if (run === null) return;
  if (hand === 'steady') apply(state, { type: 'line', across: (run.theirs + run.theirDrift * 1.5) / SIDE });
  apply(state, { type: 'lean', on: run.phase === 'pressing' ? hand === 'careless' || run.heat < (run.pushing ? HOT : 0.2) : hand === 'steady' && (crossing(run) !== undefined || (run.gap < 120 && run.speed > 8)) });
  apply(state, { type: 'landed' });
}

/** The harbour is sure to come, so whoever knows that puts up turrets before the second raid. */
const LISTS: Readonly<Record<Way, readonly Kind[]>> = {
  asked: ['mine', 'mine', 'solar', 'habitat', 'mine', 'turret', 'solar', 'refinery', 'mine', 'turret', 'solar', 'water', 'life', 'shield', 'mine', 'habitat', 'turret', 'vault', 'mine', 'refinery', 'solar', 'mine'],
  // What the engines burn takes up the store, so a vault comes early.
  pushed: ['mine', 'mine', 'solar', 'vault', 'habitat', 'mine', 'turret', 'solar', 'mine', 'engine', 'solar', 'engine', 'habitat', 'refinery', 'turret', 'mine', 'water', 'life', 'solar', 'mine', 'shield', 'mine', 'solar'],
};

/** Every call that brings or costs something, answered with its first reply as soon as it rings. The others only talk. */
function calls(way: Way): (state: GameState) => void {
  let left = [...CONTRACT_6.opening, ...CONTRACT_6.mid].filter(({ only, replies }) => (replies[0]?.effects ?? []).length > 0 && isFor(only, { path: PATH, guest: true, vex: 'asked', elder: null, kept: 0, heard: [] }));
  return (state) => {
    if (underAttack(state.rocks[0])) return;
    for (const call of left.filter(({ id }) => contract6.when[id]?.(state, NO_CHARTER) === true)) {
      left = left.filter((other) => other !== call);
      // Whoever pushes has no use for the Elder's trust.
      if (way === 'pushed' && call.who === 'elder') continue;
      const [reply] = toCall(state, call).replies;
      for (const effect of reply?.cost ?? []) apply(state, { type: 'effect', rock: 0, effect });
      for (const command of reply?.then ?? []) apply(state, command);
    }
  };
}

export function win(way: Way, hand: Hand, seed: number, watch: (state: GameState) => void = () => undefined, trust = LIKED, answers = calls(way)): Played {
  return befriend(begin(seed, trust), way, hand, (state) => { watch(state); answers(state); });
}
/** The same from any state, such as the one that a whole charter has led to. Whoever watches answers the calls as well. */
export function befriend(state: GameState, way: Way, hand: Hand, watch: (state: GameState) => void): Played {
  const rebuild = mason(), steady = hand === 'steady';
  // A careless one looks at the rock now and then, and at Comms less often.
  const looks = (every: number): boolean => steady || dayOf(state) % every === 0;
  const wanted = (now: GameState, ore: Ore): number => {
    const { gifted } = now.relations;
    if (way === 'pushed') return ore === 'ember' && now.rocks[0].buildings.some(({ kind }) => kind === 'vault') ? 14 : 0;
    return (ore === GIFT.likes.grund && !gifted.includes('grund') ? GIFT.crates : 0) + now.orders.open.filter((order) => order.ore === ore).reduce((sum, { crates, sent }) => sum + crates - sent, 0);
  };
  const list = steady ? LISTS[way] : LISTS[way].filter((kind, n, all) => kind !== 'shield' && (kind !== 'turret' || all.indexOf(kind) === n));
  return play(state, list, steady ? 0.5 : 2, steady, Infinity, {
    adapts: true, sensible: true, spare: way === 'pushed' ? ENGINE_CELLS : [],
    want: (now) => (now.rocks[0].buildings.length < 2 ? undefined : ORES.find((ore) => wanted(now, ore) > now.rocks[0].stores[ore])),
    manage(now) {
      watch(now);
      if (now.joining.run !== null) { steer(now, hand); return; }
      if (looks(9)) rebuild(now);
      const target = homeOf(now, 'grund');
      if (target !== undefined && looks(5)) {
        if (joinLacks(now, target.rock, way) === null) { apply(now, { type: 'join', rock: target.rock, how: way }); return; }
        if (way === 'asked') {
          apply(now, { type: 'present', who: 'grund', ore: GIFT.likes.grund });
          for (const { id } of [...now.orders.open]) apply(now, { type: 'deliver', rock: 0, order: id, crates: 20 });
          apply(now, { type: 'truce', who: 'grund' });
        } else if (enginesOn(now) >= 2 && now.burn.flight === null) {
          const plan = flightPlan(now, { x: 0, y: 0 }, target.rock);
          if (plan.trouble === null && now.rocks[0].stores.ember >= Math.min(14, plan.ember + burnsADay(now))) apply(now, { type: 'fly', x: 0, y: 0, beside: target.rock });
        }
      }
      if (hauler(now).docked) for (const ore of ORES) apply(now, { type: 'load', rock: 0, ore, crates: Math.max(0, Math.min(5, now.rocks[0].stores[ore] - wanted(now, ore))) });
    },
  });
}
