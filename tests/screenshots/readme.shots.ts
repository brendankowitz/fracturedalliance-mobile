/**
 * The pictures in the README and in docs/story. A scripted player brings each colony to its moment, and the real game draws it.
 * Those for the README give nothing away that happens after contract 2: `readme.rows.ts` says which go where.
 */
import { expect, test, type Page } from '@playwright/test';
import { gluedNow } from '../../src/game/care';
import { DAY, type Kind } from '../../src/game/content';
import { seedOf } from '../../src/game/code';
import type { ContractId } from '../../src/game/contracts';
import { crisisOf } from '../../src/game/crisis';
import type { GameState } from '../../src/game/state';
import { areBurning, isHigh } from '../../src/game/tide';
import type { CrisisId } from '../../src/story/crises';
import { orderOf } from '../../src/game/orders';
import { apply, step } from '../../src/game/step';
import { hauler } from '../../src/game/trade';
import { NEW_TALE } from '../../src/game/tale';
import { TALE_STORY } from '../../src/story/tale/contracts';
import { ABOARD, deal, hearNews, LASTING, newProfile, type Profile } from '../../src/progress/profile';
import { mason } from '../balance/captain';
import { BALANCED, besides, GUARDED, play } from '../balance/player';
import { HABITS, playBelt } from '../balance/quick';
import { SENSIBLE, settle } from '../balance/settler';
import { film, readyToFilm } from './film';
import { skipOpening } from '../e2e/between';

const KEY = 'fractured-alliance.profile.2';
/** Somebody who has got this far, and has kept every recording on the way. */
function charter(contract: ContractId, seed = 7): Profile {
  const stage = Number.parseInt(contract), path = (['1', '2', '3a', '4'] as const).filter((id) => Number.parseInt(id) < stage);
  return { ...newProfile(seed), tale: { ...NEW_TALE, kept: ([1, 2, 3, 4] as const).filter((n) => n < stage) }, contract, path, taleBest: Object.fromEntries(path.map((id) => [id, 90])), flown: true, heard: allHeard(contract) };
}
/** A day on which the scripted player has two rocks and a freighter. */
const MAP_DAY = 45;

/** A colony on a chosen day of a contract. */
function colony(contract: '1' | '2', day: number): Profile {
  const profile = charter(contract, contract === '1' ? 26 : 7);
  const run = deal(profile);
  play(run, contract === '1' ? BALANCED : GUARDED, 0.5, true, Math.round((day - 1) * DAY));
  run.rocks[0].alert = false;
  return { ...profile, run };
}
async function open(page: Page, profile?: Profile): Promise<void> {
  if (profile !== undefined) await page.addInitScript(([key, save]) => { localStorage.setItem(key, save); }, [KEY, JSON.stringify(profile)] as const);
  await readyToFilm(page);
  await page.goto('/');
  await expect(page.getByTestId('start')).toBeVisible({ timeout: 30_000 });
}
/** Carries on from a save, which always opens paused. */
async function carryOn(page: Page, profile: Profile, go = true): Promise<void> {
  await open(page, profile);
  await page.getByTestId('start').tap();
  if (go) await page.getByRole('button', { name: 'Go', exact: true }).tap();
}
const snap = async (page: Page, name: string): Promise<void> => {
  await page.screenshot({ path: `test-results/shots/${name}.png` });
  await film(page, name);
};
const raiders = (page: Page): ReturnType<Page['locator']> => page.getByTestId('note').filter({ hasText: /raiders|Red alert/ });

test('title', async ({ page }) => { await open(page); await page.waitForTimeout(2500); await snap(page, 'title'); });

test('flight', async ({ page }) => {
  await open(page);
  await page.getByTestId('start').tap();
  await page.getByTestId('sign').tap();
  await skipOpening(page);
  await page.waitForTimeout(4600);
  await snap(page, 'flight');
});

test('call', async ({ page }) => {
  await open(page, { ...charter('2'), heard: [] });
  await page.getByTestId('start').tap();
  await expect(page.getByRole('dialog', { name: /Vex/ })).toBeVisible();
  // The pane of glass has to be put through, and then the picture opens.
  await expect(page.locator('.glassy.open')).toBeVisible();
  await page.waitForTimeout(1200);
  await snap(page, 'call');
});

test('build', async ({ page }) => {
  const profile = colony('1', 30);
  if (profile.run !== null) profile.run.credits = Math.max(profile.run.credits, 640);
  await carryOn(page, profile, false);
  await page.getByRole('button', { name: /^Habitat/ }).tap();
  await page.waitForTimeout(700);
  await snap(page, 'build');
});

test('trade', async ({ page }) => {
  const profile = colony('1', 57);
  if (profile.run !== null) Object.assign(profile.run.rocks[0].stores, { greyline: 9, ember: 14, verdite: 6, nightglass: 3 });
  await carryOn(page, profile);
  await page.getByRole('button', { name: 'Trade' }).tap();
  const load = page.getByRole('button', { name: 'Load Ember' });
  await expect(load).toBeEnabled({ timeout: 30_000 });
  await load.dispatchEvent('pointerdown');
  await page.waitForTimeout(700);
  await snap(page, 'trade');
});

test('raid', async ({ page }) => {
  await carryOn(page, colony('2', 67.9));
  await expect(raiders(page)).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(4000);
  await snap(page, 'raid');
});

test('recording', async ({ page }) => {
  const profile = colony('2', 57);
  if (profile.run !== null) { profile.run.shipped = 238; profile.run.rocks[0].stores.ember = 5; }
  await carryOn(page, profile);
  await page.getByRole('button', { name: 'Trade' }).tap();
  await page.getByTestId('load-all').tap({ timeout: 30_000 });
  await page.getByTestId('onward').tap({ timeout: 15_000 });
  await page.waitForTimeout(1500);
  await snap(page, 'recording');
});

/** The third contract, once a freighter goes to and fro between two rocks. */
function belt(day: number): Profile {
  const profile = charter('3a');
  const run = deal(profile);
  settle(run, SENSIBLE, Math.round((day - 1) * DAY));
  run.rocks.forEach((rock) => { rock.alert = false; });
  run.finds.open = null;
  run.relations.calls = [];
  return { ...profile, run };
}

test('map', async ({ page }) => {
  await carryOn(page, belt(MAP_DAY), false);
  await page.getByRole('button', { name: 'Scan' }).tap();
  await page.waitForTimeout(900);
  await snap(page, 'map');
});

test('second', async ({ page }) => {
  await carryOn(page, belt(MAP_DAY), false);
  await page.getByRole('button', { name: 'Rock', exact: true }).tap();
  await page.locator('.spacer button').first().tap();
  await page.waitForTimeout(900);
  await snap(page, 'second');
});

test('find', async ({ page }) => {
  const profile = belt(MAP_DAY), rock = profile.run?.rocks[1]?.rock ?? 0;
  if (profile.run !== null) profile.run.finds.open = { id: 'garden', rock };
  await carryOn(page, profile, false);
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.waitForTimeout(700);
  await snap(page, 'find');
});

/** The belt that friends know by these two words and a 42. */
const belt42 = (words: string): number => seedOf(`${words} 42`) ?? 0;

test('captain', async ({ page }) => {
  await open(page, newProfile(belt42('Velvet Otter')));
  await page.getByTestId('start').tap();
  await expect(page.getByTestId('sign')).toBeVisible();
  await page.waitForTimeout(900);
  await snap(page, 'captain');
});

/** Somebody halfway through a good round of the open belt, with the hauler at the dock. */
function round(seed: number): Profile {
  const habit = HABITS[3], seen: { late?: GameState } = {};
  if (habit === undefined) throw new Error('Nobody to play');
  playBelt(seed, habit, {}, (state) => { if (state.quick.hauler === 9 && hauler(state).docked && state.quick.call === null && state.finds.open === null && state.quick.gifts.length === 0) seen.late ??= structuredClone(state); });
  if (seen.late === undefined) throw new Error('The round never got that far');
  return { ...charter('3a'), quickBest: { ring: 9, core: 11 }, quickRun: seen.late };
}

test('round and postcard', async ({ page }) => {
  await open(page, round(belt42('Copper Goose')));
  await page.getByRole('button', { name: 'Open belt' }).tap();
  await page.getByTestId('belt-on').tap();
  await page.waitForTimeout(1200);
  await snap(page, 'round');
  await page.getByRole('button', { name: 'Menu' }).tap();
  await page.getByRole('button', { name: 'End this belt' }).tap();
  await page.waitForTimeout(400);
  await page.getByRole('button', { name: /End it here/ }).tap();
  await expect(page.locator('.postcard')).toBeVisible({ timeout: 20_000 });
  await page.waitForTimeout(1200);
  await snap(page, 'postcard');
});

/** A round in which this goes wrong, from the first moment that `is` one for a picture. Nobody is on the line. */
function inCrisis(id: CrisisId, is: (state: GameState) => boolean): Profile {
  const habit = HABITS.find(({ name }) => name === 'digger'), seen: { moment?: GameState } = {};
  if (habit === undefined) throw new Error('Nobody to play');
  for (let seed = 1; seed < 200 && seen.moment === undefined; seed += 1) if (crisisOf(seed) === id) playBelt(seed, habit, {}, (state) => { if (seen.moment === undefined && state.crisis.news.length === 0 && state.quick.call === null && state.finds.open === null && state.quick.gifts.length === 0 && is(state)) seen.moment = structuredClone(state); });
  if (seen.moment === undefined) throw new Error('It never came to that');
  return { ...charter('3a'), quickRun: seen.moment };
}
for (const [id, is] of [
  ['recall', ({ crisis: { closer }, rocks: [anvil] }) => closer !== null && anvil.ships.some((ship) => ship.id === closer && ship.y > 0)],
  ['tide', (state) => isHigh(state) && state.crisis.hard && areBurning(state) && state.crisis.slip > 0.15],
  ['caretakers', (state) => gluedNow(state) >= 2 && state.crisis.marks.length >= 4],
] as const satisfies readonly (readonly [CrisisId, (state: GameState) => boolean])[]) test(id, async ({ page }) => {
  await open(page, inCrisis(id, is));
  await page.getByRole('button', { name: 'Open belt' }).tap();
  await page.getByTestId('belt-on').tap();
  await page.getByRole('button', { name: 'Go', exact: true }).tap();
  await page.waitForTimeout(900);
  await snap(page, id);
});

/** Every call of a contract, also by the names of those that come once in a charter, so that none comes up over the picture. */
function allHeard(contract: ContractId): string[] {
  const { opening, mid } = TALE_STORY[contract];
  return [...(Number.parseInt(contract) > 2 ? ABOARD : []), ...[...opening, ...mid].flatMap(({ id }) => [id, LASTING + id])];
}
test('choice', async ({ page }) => {
  await open(page, hearNews({ ...charter('2'), path: ['1', '2'], tale: { ...NEW_TALE, kept: [1, 2] } }, 1));
  await page.getByTestId('start').tap();
  await page.getByRole('button', { name: /The long haul/ }).tap();
  await page.waitForTimeout(700);
  await snap(page, 'choice');
});

test('odo', async ({ page }) => {
  // The first neighbour to call, and nobody has answered yet.
  const profile = colony('1', 5);
  await open(page, { ...profile, heard: profile.heard.filter((id) => !id.endsWith('1-odo')) });
  await page.getByTestId('start').tap();
  await expect(page.getByRole('dialog', { name: /Odo/ })).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(900);
  await snap(page, 'odo');
});

const HOME = ['mine', 'mine', 'solar', 'habitat', 'solar', 'mine', 'water', 'life', 'turret', 'habitat', 'solar', 'mine', 'solar', 'refinery'] as const satisfies readonly Kind[];
const ARMED = { '5a': [...HOME, 'habitat', 'mine', 'solar', 'turret', 'vault'], '5b': [...HOME, 'turret', 'solar', 'silo', 'silo', 'shield', 'solar', 'habitat', 'mine', 'turret'] } as const satisfies Readonly<Record<string, readonly Kind[]>>;
/** One of the two wars, once everything is built. */
function war(contract: '5a' | '5b', day: number): { profile: Profile; run: GameState } {
  const profile = charter(contract), run = deal(profile);
  // Money is no object, and whatever is hit is mended.
  const mend = mason();
  play(run, ARMED[contract], 0.5, true, Math.round((day - 1) * DAY), besides((state) => { state.credits = Math.max(state.credits, 1500); mend(state); }));
  run.rocks[0].alert = false;
  run.relations.calls = [];
  return { profile: { ...profile, run }, run };
}

test('elder', async ({ page }) => {
  // They ring when somebody else's order was filled before theirs.
  const profile = charter('3b'), run = deal(profile);
  play(run, BALANCED, 0.5, true, 30 * DAY);
  const order = orderOf(run, 'grund');
  if (order === undefined) throw new Error('They want nothing');
  order.passed = true;
  run.orders.filled = 1;
  run.rocks[0].alert = false;
  run.relations.calls = [];
  await open(page, { ...profile, run, heard: profile.heard.filter((id) => !id.endsWith('3b-elder')) });
  await page.getByTestId('start').tap();
  await expect(page.getByRole('dialog', { name: /Elder/ })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('dialog')).not.toContainText('store room');
  await page.waitForTimeout(900);
  await snap(page, 'elder');
});

test('battle', async ({ page }) => {
  const { profile, run } = war('5a', 25), [anvil] = run.rocks, boss = (): (typeof anvil.ships)[number] | undefined => anvil.ships.find(({ hull }) => hull === 'contempt');
  run.credits = 9000;
  for (const [hull, parts] of [['fighter', ['gun', 'rack']], ['fighter', ['gun', 'rack']], ['bastion', ['gun', 'shield', 'rack', 'gun']], ['scout', ['overdrive']]] as const) apply(run, { type: 'buildShip', rock: 0, hull, parts });
  run.credits = 640;
  // Its vents are open after a broadside, which is when it can be hurt.
  while ((boss()?.vent ?? 0) === 0 && run.result === null) step(run);
  anvil.focus = boss()?.id ?? null;
  await carryOn(page, profile, false);
  await page.getByRole('button', { name: 'Fleet' }).tap();
  await page.getByRole('button', { name: 'Go', exact: true }).tap();
  await page.getByTestId('racks').tap();
  await page.waitForTimeout(1300);
  await snap(page, 'battle');
});

test('aiming and barrage', async ({ page }) => {
  const { profile, run } = war('5b', 62);
  run.credits = 640;
  run.barrage.stock = { blast: 8, scatter: 1, burner: 0, breaker: 0, decoy: 3 };
  // By now their great shield has worn off.
  run.barrage.sent = 9;
  await carryOn(page, profile, false);
  await page.getByRole('button', { name: /^Missiles/ }).tap();
  await page.waitForTimeout(600);
  const touch = await page.context().newCDPSession(page), finger = async (type: 'touchStart' | 'touchMove' | 'touchEnd', at?: { x: number; y: number }): Promise<void> => { await touch.send('Input.dispatchTouchEvent', { type, touchPoints: at === undefined ? [] : [at] }); };
  await finger('touchStart', { x: 145, y: 228 });
  for (let n = 1; n <= 8; n += 1) await finger('touchMove', { x: 145 + n * 22, y: 228 + n * 12 });
  await finger('touchEnd');
  await page.waitForTimeout(500);
  await snap(page, 'aiming');
  await page.getByTestId('launch').tap();
  await page.waitForTimeout(700);
  await page.getByTestId('launch').tap();
  await page.getByRole('button', { name: 'Go', exact: true }).tap();
  await expect(page.getByText('Coming down')).toBeVisible({ timeout: 60_000 });
  await page.waitForTimeout(4200);
  await snap(page, 'barrage');
});

test('court', async ({ page }) => {
  // The warship is gone, and somebody has asked to see the record.
  const { profile, run } = war('5a', 25);
  run.fleet.sunk = ['Contempt of Court'];
  if (run.fleet.contempt !== null) Object.assign(run.fleet.contempt, { hp: 0, next: null });
  step(run);
  apply(run, { type: 'stormCourt' });
  run.storm.guards = 0;
  step(run);
  run.relations.calls = [];
  await open(page, profile);
  await page.getByTestId('start').tap();
  await page.getByTestId('enter').tap({ timeout: 30_000 });
  await expect(page.getByTestId('hall')).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(1500);
  await snap(page, 'court');
});

test('joining', async ({ page }) => {
  await page.goto('/?join=asked');
  await page.getByTestId('go-on').tap({ timeout: 30_000 });
  await page.waitForTimeout(9000);
  await snap(page, 'joining');
});

test('harbour', async ({ page }) => {
  await page.goto('/?join=dock-gate');
  await expect(page.locator('canvas')).toBeVisible({ timeout: 30_000 });
  await page.waitForTimeout(2500);
  await snap(page, 'harbour');
});

test('money', async ({ page }) => {
  const profile = colony('2', 57);
  if (profile.run !== null) Object.assign(profile.run.rocks[0].stores, { greyline: 6, ember: 9 });
  await carryOn(page, profile, false);
  await page.getByRole('button', { name: /^Credits/ }).tap();
  await expect(page.locator('.sheet.money')).toBeVisible();
  await page.waitForTimeout(700);
  await snap(page, 'money');
});

test('plans', async ({ page }) => {
  const profile = colony('2', 14);
  if (profile.run !== null) { profile.run.credits = 620; profile.run.plans.owned = []; profile.run.plans.coming = []; }
  await carryOn(page, profile, false);
  await page.getByRole('button', { name: /^Twin turret/ }).tap();
  await page.waitForTimeout(700);
  await snap(page, 'plans');
});
