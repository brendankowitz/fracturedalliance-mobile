/** Players of the open belt with habits of their own. Each looks at the rock a few times a day and does the next thing it believes in. */
import { CELLS, ENGINE_CELLS } from '@game/board';
import { askOf, aboard, canDeepen, drillCost, setupOf, type Gift } from '@game/quick';
import { affords, canBuild, costToBuild, digging, fits, lacking, roomIn, stored, storeSize, supply, tightest } from '@game/colony';
import { DAY, ORES, type Kind, type Ore } from '@game/content';
import { areBehind } from '@game/care';
import { areTidying, isCare } from '@game/glue';
import { newGame } from '@game/newGame';
import type { Setup } from '@game/rules';
import { dayOf, finished, underAttack, type GameState } from '@game/state';
import { apply, step } from '@game/step';
import { enginesHere, FALL, forecast, isFalling, isTide } from '@game/tide';
import { askedFor, canBuy, hauler } from '@game/trade';
import { hasPlans, isTurret } from '@game/turrets';
import { nextCall, NO_CHARTER } from '../../src/app/story';
import { planner, worth } from './player';

export interface Habit {
  readonly name: string;
  /** How many of each it would have when `n` haulers have come. */
  readonly wants: (n: number) => Partial<Record<Kind, number>>;
  /** Places it keeps free, so that people stay comfortable. */
  readonly spare: number;
  /** How short of an ask it may be and still go to Odo for the rest. */
  readonly buys: number;
  /** The most it pays for a deep drill, unless it is rich. */
  readonly drills: number;
  /** Whether it refuses Vex, to be raided. */
  readonly dares: boolean;
  readonly likes: (gift: Gift) => number;
  /** The hauler from which it buys the plans for twin turrets, and puts them where its pop guns are. Until then it has two pop guns for each. */
  readonly plans: number;
  /** Whether it repairs, answers alarms and looks after its people. */
  readonly careful: boolean;
  /** Whether it gets ready once it is warned of something that threatens everyone, and goes for the ship that matters. */
  readonly heeds: boolean;
}
const likes = (...order: readonly string[]) => (gift: Gift): number => {
  const place = order.indexOf(gift.type === 'blueprint' ? gift.id : gift.type === 'building' ? gift.kind : gift.type);
  return place < 0 ? -99 : -place;
};
const capped = (n: number, most: number): number => Math.max(0, Math.min(most, Math.floor(n)));

export const HABITS: readonly Habit[] = [
  {
    name: 'digger', plans: Infinity, spare: 0, buys: 12, drills: 1500, dares: false, careful: true, heeds: true,
    wants: (n) => ({ mine: capped(3 + n * 0.6, 9), refinery: capped(n / 2.5, 4), vault: capped(n / 3, 5), turret: capped((n - 1) / 3, 2), shield: capped(n / 7, 1) }),
    likes: likes('drills', 'refinery', 'people', 'veins', 'habitat', 'life', 'buried', 'insured', 'wells', 'turret', 'loud', 'shield', 'hull', 'salvage'),
  },
  {
    name: 'landlord', plans: Infinity, spare: 3, buys: 60, drills: 1000, dares: false, careful: true, heeds: true,
    wants: (n) => ({ mine: capped(3 + n * 0.35, 6), habitat: capped(1 + n * 0.55, 8), refinery: capped(n / 5, 2), vault: capped(n / 4, 3), turret: capped((n - 1) / 3, 2), shield: capped(n / 7, 1) }),
    likes: likes('loud', 'people', 'drills', 'habitat', 'life', 'wells', 'refinery', 'insured', 'shield', 'turret', 'hull', 'salvage', 'buried'),
  },
  {
    name: 'fighter', plans: 2, spare: 0, buys: 25, drills: 700, dares: true, careful: true, heeds: true,
    wants: (n) => ({ mine: capped(3 + n * 0.45, 7), refinery: capped(n / 3.5, 3), vault: capped(n / 3, 4), turret: capped(n * 0.5, 6), shield: capped(n / 5, 2) }),
    likes: likes('salvage', 'hull', 'drills', 'turret', 'shield', 'refinery', 'people', 'habitat', 'life', 'insured', 'buried', 'wells'),
  },
  {
    name: 'bit of each', plans: 6, spare: 1, buys: 25, drills: 1000, dares: false, careful: true, heeds: true,
    wants: (n) => ({ mine: capped(3 + n * 0.45, 7), refinery: capped(n / 3, 3), vault: capped(n / 3, 4), turret: capped(n / 3, 4), shield: capped(n / 6, 1) }),
    likes: likes('refinery', 'drills', 'people', 'turret', 'habitat', 'life', 'hull', 'shield', 'salvage', 'insured', 'wells', 'loud', 'buried'),
  },
  {
    // Buys everything Odo will sell, whether or not it is needed.
    name: 'buyer', plans: Infinity, spare: 1, buys: Infinity, drills: 700, dares: false, careful: true, heeds: true,
    wants: (n) => ({ mine: capped(3 + n * 0.45, 7), refinery: capped(n / 3, 3), vault: capped(n / 3, 5), turret: capped(n / 3, 4), shield: capped(n / 6, 1) }),
    likes: likes('refinery', 'people', 'drills', 'turret', 'habitat', 'life', 'hull', 'shield', 'salvage', 'insured', 'wells', 'loud', 'buried'),
  },
  { name: 'careless', plans: Infinity, spare: 0, buys: 0, drills: 0, dares: true, careful: false, heeds: false, wants: (n) => ({ mine: capped(3 + n, 9) }), likes: () => 0 },
];

/** The twin turrets it wants against the fleet. */
const GUARDS = 4;
const enginesOf = ([anvil]: GameState['rocks']): number => anvil.buildings.filter(({ kind }) => kind === 'engine').length;
/** The engines it wants in the great tide: one, and one more when those that run cannot hold us however hard they burn. */
const wanted = (state: GameState): number => { const running = enginesHere(state).length; return isFalling(state) && running > 0 && running < ENGINE_CELLS.length && forecast(state, running, true, true) >= 1 ? running + 1 : 1; };
/** The ember it keeps for them, whatever a hauler wants. */
const kept = (state: GameState, habit: Habit): number => (habit.heeds && isTide(state) ? Math.ceil(1.3 * FALL.ember * Math.max(1, enginesOf(state.rocks)) * Math.min(FALL.days, (state.crisis.due - state.tick) / DAY + FALL.days)) : 0);
/** What it can best do without. A mine leaves its worker and its power to the engine. */
const SPARES: readonly Kind[] = ['mine', 'refinery', 'vault', 'popgun', 'turret', 'solar', 'habitat', 'water', 'life'];
/** Clears what it needs least of what stands over a bell, looks after the ember, and burns hard when it has to. */
function sitOut(state: GameState): void {
  const [anvil] = state.rocks, engines = enginesOf(state.rocks), { crisis } = state;
  if (engines < wanted(state) && state.credits > costToBuild(state, 'engine') && !EVERY.some((cell) => fits(state, anvil, 'engine', cell))) {
    const [old] = anvil.buildings.filter(({ cell, kind }) => ENGINE_CELLS.includes(cell) && kind !== 'engine').sort((a, b) => SPARES.indexOf(a.kind) - SPARES.indexOf(b.kind));
    if (old !== undefined) apply(state, { type: 'scrap', rock: 0, cell: old.cell });
  }
  if (engines > 0 && anvil.stores.ember < engines * 8 * FALL.ember && canBuy(state, anvil, 'ember', 5)) apply(state, { type: 'buy', rock: 0, ore: 'ember', crates: 5 });
  const hard = isFalling(state) && forecast(state, enginesHere(state).length, false) >= 1;
  if (crisis.hard !== hard) apply(state, { type: 'giveAll' });
}
/** Everybody goes out when there are more flags than those without a job can talk away, or a good part of us is glued. */
function sendOut(state: GameState): void {
  const { hard, marks } = state.crisis, out = areTidying(state) && (hard ? marks.length > 0 : areBehind(state));
  if (hard !== out) apply(state, { type: 'giveAll' });
}
const EVERY = Array.from({ length: CELLS }, (_, cell) => cell);
const readying = ({ crisis: { now, over } }: GameState, { heeds }: Habit): boolean => heeds && now !== null && over === null;
/** What it would build next, with what that needs first. */
function next(state: GameState, habit: Habit): Kind | null {
  const [anvil] = state.rocks, plan = supply(state, anvil, true), wants = { ...habit.wants(state.quick.hauler) }, readies = readying(state, habit);
  if (readies && state.crisis.now === 'recall') wants.turret = Math.max(wants.turret ?? 0, GUARDS);
  const have = (kind: Kind): number => anvil.buildings.filter((b) => b.kind === kind).length, room = (kind: Kind): boolean => EVERY.some((cell) => fits(state, anvil, kind, cell));
  const grow = (): Kind | null => {
    const need = tightest(plan), kind: Kind = need === 'housing' ? 'habitat' : need === 'air' ? 'life' : 'water';
    return room(kind) ? kind : null;
  };
  if (habit.careful && Math.min(plan.air, plan.water) < anvil.people + habit.spare) { const kind: Kind = plan.air <= plan.water ? 'life' : 'water'; if (room(kind)) return powered(kind); }
  if (readies && isTide(state) && enginesOf(state.rocks) < wanted(state) && lacking(state, anvil, 'engine')?.includes('worker') !== true) return powered('engine');
  for (const wish of readies && state.crisis.now === 'recall' ? ['turret', 'shield', 'mine', 'refinery', 'vault', 'habitat'] as const : ['mine', 'turret', 'refinery', 'vault', 'shield', 'habitat'] as const) {
    const kind = wish === 'turret' && !hasPlans(state, wish) ? 'popgun' : wish, enough = wish !== 'turret' ? wants[wish] ?? 0 : kind === 'turret' ? (wants.turret ?? 0) - Math.floor(have('popgun') / 2) : 2 * ((wants.turret ?? 0) - have('turret'));
    if (have(kind) >= Math.max(enough + (kind === 'mine' && habit.careful ? Math.floor(state.credits / 800) : 0), state.quick.free.includes(kind) ? have(kind) + 1 : 0) || !room(kind)) continue;
    const why = lacking(state, anvil, kind);
    if (why?.includes('worker') === true) { if (roomIn(plan) > anvil.people + habit.spare) continue; const more = grow(); if (more !== null) return powered(more); continue; }
    return powered(kind);
  }
  return null;
  function powered(kind: Kind): Kind { return lacking(state, anvil, kind)?.includes('power') === true && room('solar') ? 'solar' : kind; }
}

/** Returns whether there was a choice: two answers or more that it could pay for. */
function answer(state: GameState, habit: Habit): boolean {
  const call = nextCall(state, [], NO_CHARTER);
  if (call === null) return false;
  const ready = call.who === 'vex' && habit.dares ? [...call.replies].reverse() : call.replies;
  const open = ready.filter(({ cost = [] }) => cost.every((effect) => affords(state, state.rocks[0], effect))), reply = open.find(({ cost = [] }) => !cost.some((effect) => 'credits' in effect && effect.credits < -200));
  for (const effect of reply?.cost ?? []) apply(state, { type: 'effect', rock: 0, effect });
  // Some have more to say, and what the answer does comes with the last of it.
  let last = reply;
  while (last?.after?.replies[0] !== undefined) last = last.after.replies[0];
  for (const command of last?.then ?? []) apply(state, command);
  return open.length > 1;
}

/** Loads what the hauler asked for, and sells the rest only when the store is getting full. */
function trade(state: GameState, habit: Habit): void {
  const [anvil] = state.rocks, ask = askOf(state, state.quick.hauler), clock = hauler(state), store = storeSize(anvil);
  const load = (ore: Ore, crates: number): void => { if (crates > 0) apply(state, { type: 'load', rock: 0, ore, crates: Math.min(crates, anvil.stores[ore] - (ore === 'ember' ? kept(state, habit) : 0)) }); };
  if (clock.docked) {
    let hold = aboard(state);
    if (ask.some !== null) load(ask.some.ore, ask.some.crates - hold.some);
    for (const ore of [...ORES].reverse()) { hold = aboard(state); if (ore !== ask.some?.ore || hold.some >= ask.some.crates) load(ore, ask.crates - hold.all); }
    hold = aboard(state);
    if (habit.careful && (state.quick.full || hold.all >= ask.crates)) for (const ore of [...ORES].reverse()) load(ore, stored(anvil) - Math.max(store * 0.35, askOf(state, state.quick.hauler + 1).crates * 0.3));
    else if (!habit.careful) for (const ore of ORES) load(ore, 99);
  }
  // Buys only what will not be dug in time.
  if (habit.buys === 0) return;
  const hold = aboard(state), left = (clock.docked ? state.rules.haulerStays * DAY - clock.ticks : clock.ticks + state.rules.haulerStays * DAY) / DAY;
  if (state.quick.full && clock.docked) return;
  const short = ask.crates - hold.all - stored(anvil) - digging(state, anvil) * left, some = ask.some === null ? 0 : ask.some.crates - hold.some - anvil.stores[ask.some.ore];
  // The one that buys all it can afford stops only at the last of its money, once it has mines to live on.
  if (habit.buys === Infinity && state.quick.hauler > 2) { for (const ore of ORES) while (state.credits > askedFor(state, ore, 5) + 100 && !state.quick.full && apply(state, { type: 'buy', rock: 0, ore, crates: 5 }).length > 0); return; }
  if (left > 9 || (short <= 0 && some <= 0) || short > habit.buys) return;
  const ore = ask.some !== null && some > 0 ? ask.some.ore : [...ORES].sort((a, b) => askedFor(state, a, 1) - askedFor(state, b, 1))[0] ?? 'greyline';
  if (canBuy(state, anvil, ore, 5)) apply(state, { type: 'buy', rock: 0, ore, crates: 5 });
}

export interface Round { readonly state: GameState; readonly filled: number; readonly day: number; readonly hits: number; readonly downed: number; readonly bought: number; readonly most: number;
  /** The hauler that was awaited at each choice of answers, gift and drill, and at each thing built. */
  readonly decided: readonly number[]; readonly built: readonly number[]; readonly over: 'short' | 'command' | 'endless' }
export function playBelt(seed: number, habit: Habit, change: Partial<Setup> = {}, look?: (state: GameState) => void): Round {
  const state = newGame('2', seed, { ...setupOf(seed), ...change }, 'quick'), [anvil] = state.rocks;
  const decided: number[] = [], built: number[] = [];
  /** Raiders shot down. Counted as ships and not as salvage, because a full store takes none. */
  const downed = new Set<number>();
  let hits = 0, bought = 0, most = 0;
  const twins = planner();
  while (state.result === null && dayOf(state) < 400) {
    const raiders = new Set(anvil.ships.filter((ship) => ship.side !== 'us').map(({ id }) => id));
    for (const event of step(state)) { if (event.type === 'hit' || event.type === 'destroyed') hits += 1; if (event.type === 'shipDown' && raiders.has(event.ship)) downed.add(event.ship); }
    look?.(state);
    if (state.tick % 20 !== 0) continue;
    if (readying(state, habit) && isTide(state)) sitOut(state);
    if (readying(state, habit) && isCare(state)) sendOut(state);
    const stock = stored(anvil), sold = state.shipped;
    trade(state, habit);
    bought += Math.max(0, stored(anvil) - stock + state.shipped - sold);
    if (state.quick.gifts.length > 0) decided.push(state.quick.hauler);
    if (answer(state, habit)) decided.push(state.quick.hauler);
    most = Math.max(most, state.credits);
    if (state.quick.gifts.length > 0) apply(state, { type: 'gift', choice: habit.likes(state.quick.gifts[0] as Gift) >= habit.likes(state.quick.gifts[1] as Gift) ? 0 : 1 });
    const { closer } = state.crisis;
    if (habit.heeds && closer !== null && anvil.focus !== closer) apply(state, { type: 'focus', rock: 0, ship: closer });
    if (!habit.careful && state.tick % (DAY * 3) !== 0) continue;
    if (habit.careful && anvil.buildings.some((b) => b.hurt) && state.credits < state.rules.repairCost) apply(state, { type: 'loan' });
    for (const b of anvil.buildings) if (b.hurt) apply(state, { type: 'repair', rock: 0, cell: b.cell });
    if (habit.careful && underAttack(anvil) !== anvil.alert && anvil.buildings.some((b) => isTurret(b) && finished(b))) apply(state, { type: 'alert', rock: 0 });
    for (const b of anvil.buildings) if (b.kind === 'mine' && finished(b) && anvil.site.seams[b.cell] === null) apply(state, { type: 'scrap', rock: 0, cell: b.cell });
    // Whoever still wants an engine spends on nothing else.
    const saves = readying(state, habit) && isTide(state) && enginesOf(state.rocks) < wanted(state);
    // They are of no more use, and the square is.
    if (state.crisis.over !== null) for (const b of anvil.buildings) if (b.kind === 'engine') apply(state, { type: 'scrap', rock: 0, cell: b.cell });
    const cost = drillCost(state), shallow = anvil.buildings.find((b) => canDeepen(state, anvil, b) && b.on);
    if (shallow !== undefined && !(cost > 0 && saves) && cost <= Math.max(habit.drills, state.credits / 2) && state.credits >= cost + (cost > 0 ? 150 : 0) && (cost === 0 || state.quick.hauler > 3) && apply(state, { type: 'drill', rock: 0, cell: shallow.cell }).length > 0) { decided.push(state.quick.hauler); continue; }
    if (state.quick.hauler >= habit.plans || (readying(state, habit) && state.crisis.now === 'recall')) twins(state);
    const kind = next(state, habit);
    if (kind === null || lacking(state, anvil, kind) !== null || (costToBuild(state, kind) > 0 && state.credits - costToBuild(state, kind) < (saves ? 0 : 60))) continue;
    const cell = EVERY.filter((c) => canBuild(state, anvil, kind, c)).sort((a, b) => worth(anvil, kind, b) - worth(anvil, kind, a))[0];
    if (cell !== undefined && apply(state, { type: 'build', rock: 0, kind, cell }).length > 0) built.push(state.quick.hauler);
  }
  const over = state.result === null ? 'endless' : anvil.buildings.some((b) => b.kind === 'command') ? 'short' : 'command';
  return { state, filled: state.quick.filled, day: dayOf(state), hits, downed: downed.size, bought, most, decided, built, over };
}
