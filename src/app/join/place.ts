/** The trial of two rocks becoming one place, by a developer's address only: a made-up game of our base and the Elder's rock. */
import { DECKS } from '@game/push';
import { crossing, HOT, SIDE, type Mood } from '@game/approach';
import { addColony, beltRock, siteOf } from '@game/belt';
import { cellOf } from '@game/board';
import { BUILD_TICKS, DAY, type Kind } from '@game/content';
import { harbourRock, STREETS } from '@game/harbour';
import { beginJoin } from '@game/joining';
import { newGame } from '@game/newGame';
import { colonyAt, contractOf, newBuilding, newColony, type Colony, type GameState } from '@game/state';
import { apply, step } from '@game/step';
import { deal, newProfile, type Profile, type ProfileStore } from '@progress/profile';
import { NO_CHARTER, nextCall } from '../story';
import { loadTale } from '../story/told';

/** On Anvil the first row lies along the edge that meets the other rock, and on theirs the last one. */
const OURS: readonly (readonly [Kind, number, number])[] = [
  ['solar', 1, 0], ['habitat', 3, 0], ['habitat', 0, 1], ['turret', 2, 1], ['life', 4, 1], ['solar', 5, 1], ['refinery', 1, 2], ['mine', 0, 3], ['water', 4, 3], ['vault', 3, 3], ['mine', 2, 4], ['solar', 5, 4], ['solar', 3, 5], ['solar', 0, 5], ['engine', 2, 5], ['engine', 5, 5], ['engine', 5, 2],
];
const THEIRS: readonly (readonly [Kind, number, number])[] = [
  ['habitat', 1, 0], ['solar', 3, 0], ['mine', 4, 1], ['habitat', 0, 2], ['refinery', 4, 2], ['vault', 1, 3], ['mine', 5, 3], ['water', 3, 4], ['life', 0, 4], ['habitat', 2, 5], ['solar', 3, 3], ['solar', 5, 5], ['turret', 0, 5], ['solar', 5, 0], ['solar', 2, 1],
];
/** Puts up what is asked for, with a seam under every mine and ice under the waterworks. */
function settle(state: GameState, colony: Colony, plan: typeof OURS): void {
  const seams = [...colony.site.seams], used = new Set(plan.map(([, i, j]) => cellOf(i, j)));
  seams.forEach((_, cell) => { if (used.has(cell)) seams[cell] = null; });
  let ore = 0;
  for (const [kind, i, j] of plan) {
    const cell = cellOf(i, j);
    if (kind === 'mine') { seams[cell] = (['ember', 'verdite', 'greyline'] as const)[ore % 3] ?? 'ember'; ore += 1; }
    if (kind === 'water') seams[cell] = 'ice';
    colony.buildings.push(newBuilding(state.nextId, kind, cell, BUILD_TICKS));
    state.nextId += 1;
  }
  // The usual craters may lie under a building of the plan.
  Object.assign(colony, { site: { seams, craters: colony.site.craters.filter((cell) => !used.has(cell)) } });
}

/** Both rocks shortly before they touch, or, for `after`, lying together already. */
function newPlace(mood: Mood, after: boolean): GameState {
  const state = newGame('3a', 11), [ours] = state.rocks, spot = state.belt.map.find(({ id }) => id !== 0);
  if (spot === undefined) throw new Error('This contract has no map');
  state.rocks = [ours];
  // Nobody comes of their own accord, and nobody counts the days.
  state.raid.sent = contractOf(state).raids.length;
  state.rules = { ...state.rules, deadline: 7 };
  state.credits = 1400;
  state.tick = 3 * DAY;
  Object.assign(spot, { name: 'Kettle', seen: true, find: false });
  const theirs = newColony(spot.id, 'grund', siteOf(state, spot), 12, state.nextId);
  state.nextId += 1;
  addColony(state, theirs);
  ours.people = 12;
  settle(state, ours, OURS);
  settle(state, theirs, THEIRS);
  theirs.stores.ember = theirs.stores.verdite = 6;
  beginJoin(state, spot.id, 'grund', mood, []);
  while (after && state.joining.run !== null) {
    const { run } = state.joining;
    apply(state, { type: 'line', across: (run.theirs + run.theirDrift * 1.5) / SIDE });
    apply(state, { type: 'lean', on: run.phase === 'pressing' ? run.heat < (run.pushing ? HOT : 0.2) : crossing(run) !== undefined || (run.gap < 120 && run.speed > 8) });
    apply(state, { type: 'landed' });
    step(state);
  }
  return state;
}

/** Whoever has come as far as the last contract. */
const AT_LAST: Profile = { ...newProfile(11), captain: 'smuggler', contract: '7', path: ['1', '2', '3a', '4', '5a', '6'], plates: [1, 2, 3, 4, 5, 6], joined: [{ who: 'grund', how: 'asked' }], tale: { kept: [1, 2, 4], burned: [3], vex: 'asked', elder: 'asked' } };
/** At the gate of the harbour, with the Elder beside us, or already on the way in by force. */
function newDock(at: string): GameState {
  const state = deal(AT_LAST);
  const [ours] = state.rocks, there = harbourRock(state), anvil = beltRock(state, 0), theirs = colonyAt(state, state.joining.pieces[0]?.rock ?? -1);
  if (there === undefined || anvil === undefined || theirs === undefined) throw new Error('This contract has no harbour');
  ours.buildings = ours.buildings.filter(({ kind }) => kind === 'command');
  settle(state, ours, OURS);
  if (theirs.buildings.length < 4) settle(state, theirs, THEIRS);
  Object.assign(anvil, { x: there.x + 8, y: there.y });
  step(state);
  if (at === 'gate') return state;
  apply(state, { type: 'playEvidence' });
  apply(state, { type: 'chooseEnd', end: at === 'line' || at === 'open' ? 'choice' : 'force' });
  if (at === 'line') { state.harbour.streets.fill('open', 0, 2); return state; }
  if (at === 'open') { Object.assign(state.harbour.line ?? {}, { heard: 1 }); for (let n = 0; n < STREETS; n += 1) step(state); return state; }
  // `dock-3`: the third deck is in front of us.
  const { push, streets } = state.harbour, deck = Math.max(0, Math.min(DECKS, Number(at) || 0) - 1);
  if (push === undefined) return state;
  if (at === 'over') { push.phase = 'resting'; streets.fill('dark'); apply(state, { type: 'stepOut' }); return state; }
  if (deck === 0) return state;
  Object.assign(push, { phase: 'siren', gap: 0, speed: 0, deck });
  streets.fill('dark', 0, deck);
  return state;
}

/** A profile that stands in the middle of that game, with every call heard already. */
function profileFor(state: GameState): Profile {
  const heard: string[] = [];
  // Once we have a second rock there is more to say.
  for (const later of [structuredClone(state), ...(state.contract === '7' ? [] : [newPlace('asked', true)])]) for (let day = 0; day < 40; day += 1) {
    later.tick = day * DAY;
    for (let call = nextCall(later, heard, NO_CHARTER); call !== null && !heard.includes(call.id); call = nextCall(later, heard, NO_CHARTER)) heard.push(call.id);
  }
  return { ...(state.contract === '7' ? AT_LAST : newProfile(11)), contract: state.contract, run: state, heard, flown: true };
}

/** What the address asks for: `?join` or `?join=pushed`, and `-after` for what comes after it. `?join=dock-gate`, `?join=dock-line` and `?join=dock` are the gate of the harbour and what can follow, and `?join=dock-open` and `?join=dock-over` its two ends. It is gone when the window is closed. */
export async function trialStore(asked: string): Promise<ProfileStore> {
  await loadTale();
  const [mood, after] = asked.split('-');
  let text = JSON.stringify(profileFor(mood === 'dock' ? newDock(after ?? '') : newPlace(mood === 'pushed' ? 'pushed' : 'asked', after === 'after')));
  return { read: () => text, write: (now) => { text = now; } };
}
