/** The last contract of the new story: the way to the gate, and the harbour pushed in, each with a steady hand and a careless one. */
import { HOT } from '@game/approach';
import { ENGINE_CELLS } from '@game/board';
import { ORES, TICKS_PER_SECOND, type Kind, type Ore } from '@game/content';
import { harbourRock } from '@game/harbour';
import { enginesOn, flightPlan } from '@game/move';
import { nearest } from '@game/push';
import { dayOf, type GameState } from '@game/state';
import { apply, step } from '@game/step';
import type { GameEvent } from '@game/systems';
import { hauler } from '@game/trade';
import { taleFrom } from '@progress/address';
import { deal } from '@progress/profile';
import { mason } from './captain';
import type { Hand } from './crossfire';
import { play, type Played } from './player';

/** Seconds until somebody has seen what is new, and how far off the mark their thumb is. */
const HANDS: Readonly<Record<Hand | 'clumsy', { readonly sees: number; readonly off: number }>> = { steady: { sees: 0.45, off: 0.07 }, clumsy: { sees: 0.95, off: 0.17 }, careless: { sees: 2.4, off: 0.3 } };
/** Somebody at the one wheel and the one button. A careless one does not wait for the ferries until somebody has said so, and never lets the seam rest. */
export function pusher(hand: keyof typeof HANDS, seed: number): (state: GameState) => void {
  const { sees, off } = HANDS[hand];
  let mark = 0, seen = 0, n = seed;
  return (state) => {
    const { push } = state.harbour;
    if (push === undefined) return;
    const careless = hand === 'careless', threat = nearest(push);
    if (threat !== undefined && threat.lane !== mark) {
      seen += 1 / TICKS_PER_SECOND;
      if (seen >= sees) { mark = threat.lane; seen = 0; n += 1; apply(state, { type: 'swing', across: mark + off * Math.sin(n * 7.3) }); }
    }
    apply(state, { type: 'sound' });
    const wants = push.phase === 'closing' ? !careless && push.gap < 110 : push.phase === 'clearing' ? careless && push.since < 1 : careless || push.heat < (push.on ? HOT : 0.2);
    if (wants !== push.on) apply(state, { type: 'drive', on: wants });
  };
}
export interface Pushed { readonly state: GameState; readonly seconds: number; readonly events: readonly GameEvent[] }
/** Plays one attempt to its end, whichever that is. */
export function pushIn(state: GameState, hand: keyof typeof HANDS, seed: number): Pushed {
  const plays = pusher(hand, seed), events: GameEvent[] = [];
  let ticks = 0;
  while (state.harbour.push !== undefined && state.harbour.push.phase !== 'resting' && ticks < 600 * TICKS_PER_SECOND) { plays(state); events.push(...step(state)); ticks += 1; }
  return { state, seconds: ticks / TICKS_PER_SECOND, events };
}

/** What comes before the gate: turrets against his ships first, and then an engine and the ember for it. */
const LIST: readonly Kind[] = ['mine', 'mine', 'solar', 'habitat', 'turret', 'mine', 'vault', 'solar', 'turret', 'engine', 'mine', 'solar', 'refinery', 'habitat', 'turret', 'solar', 'water', 'life', 'mine', 'shield', 'engine', 'solar', 'turret', 'mine', 'solar'];
/** What the charter has settled before the last contract. */
export const ROADS = { both: '', vex: '&elder=pushed', elder: '&vex=stormed', nobody: '&vex=stormed&elder=pushed&burned=1,2,3,4' } as const;
export type Road = keyof typeof ROADS;
/** The whole of it: from the first day to the gate, and by force to the end. */
export const reach = (road: Road, hand: Hand, seed: number, watch?: (state: GameState) => void): Played => arrive(deal({ ...taleFrom(new URLSearchParams(`tale=7${ROADS[road]}`), seed), captain: null }), hand, seed, watch);
/** The same from any state, such as the one that a whole charter has led to. */
export function arrive(state: GameState, hand: Hand, seed: number, watch: (state: GameState) => void = () => undefined): Played {
  const rebuild = mason(), steady = hand === 'steady', plays = pusher(steady ? 'steady' : 'clumsy', seed);
  const hasVault = (): boolean => state.rocks[0].buildings.some(({ kind }) => kind === 'vault'), keeps = (ore: Ore): number => (ore === 'ember' && hasVault() ? 18 : 0);
  // A careless one looks after things now and then, and thinks that two turrets will do.
  const list = steady ? LIST : LIST.filter((kind, n, all) => kind !== 'shield' && (kind !== 'turret' || all.indexOf(kind) === n)), looks = (every: number): boolean => steady || dayOf(state) % every === 0;
  return play(state, list, steady ? 0.5 : 2, steady, Infinity, {
    adapts: true, sensible: true, spare: ENGINE_CELLS,
    want: (now) => (now.rocks[0].buildings.length > 1 && keeps('ember') > now.rocks[0].stores.ember ? 'ember' : undefined),
    manage(now) {
      const { harbour } = now;
      watch(now);
      if (harbour.push !== undefined) { plays(now); if (harbour.push.phase === 'resting') apply(now, { type: 'stepOut' }); return; }
      if (harbour.settled) { apply(now, { type: 'closeStory' }); return; }
      if (harbour.phase === 'gate') { apply(now, { type: 'playEvidence' }); apply(now, { type: 'chooseEnd', end: 'force' }); return; }
      if (looks(9)) rebuild(now);
      const there = harbourRock(now);
      if (there !== undefined && looks(5) && enginesOn(now) > 0 && now.burn.flight === null) {
        const plan = flightPlan(now, { x: 0, y: 0 }, there.id);
        if (plan.trouble === null && now.rocks[0].stores.ember >= Math.min(18, plan.ember)) apply(now, { type: 'fly', x: 0, y: 0, beside: there.id });
      }
      if (hauler(now).docked) for (const ore of ORES) apply(now, { type: 'load', rock: 0, ore, crates: Math.max(0, Math.min(5, now.rocks[0].stores[ore] - keeps(ore))) });
    },
  });
}
