/** The pictures in the README. A scripted player brings each colony to its moment, and the real game draws it. */
import { expect, test, type Page } from '@playwright/test';
import { gluedNow } from '../../src/game/care';
import { DAY, type Kind } from '../../src/game/content';
import { seedOf } from '../../src/game/code';
import type { ContractId } from '../../src/game/contracts';
import { crisisOf } from '../../src/game/crisis';
import type { GameState } from '../../src/game/state';
import { areBurning, isHigh } from '../../src/game/tide';
import type { CrisisId } from '../../src/story/crises';
import { apply, step } from '../../src/game/step';
import { hauler } from '../../src/game/trade';
import { CONTRACT_STORY, type StoryContractId } from '../../src/story/contracts';
import { TRUTHS } from '../../src/story/truths';
import { deal, newProfile, type Profile } from '../../src/progress/profile';
import { mason } from '../balance/captain';
import { BALANCED, besides, GUARDED, play } from '../balance/player';
import { tribunal, usual } from '../balance/court';
import { FILLER, GOOD_TURRETS, MIX, talker } from '../balance/people';
import { HABITS, playBelt } from '../balance/quick';
import { fly, ready, STEADY } from '../balance/rammer';
import { SENSIBLE, settle } from '../balance/settler';
import { film, readyToFilm } from './film';

const KEY = 'fractured-alliance.profile.2';
/** A day on which the scripted player has two rocks and a freighter. */
const MAP_DAY = 45;

/** A colony on a chosen day of a contract. */
function colony(contract: ContractId, day: number, heard: readonly string[] = allHeard(contract)): Profile {
  const profile: Profile = { ...newProfile(contract === '1' ? 26 : 7), contract, flown: true, heard };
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
  await page.waitForTimeout(4600);
  await snap(page, 'flight');
});

test('call', async ({ page }) => {
  await open(page, { ...newProfile(7), contract: '2', flown: true });
  await page.getByTestId('start').tap();
  await expect(page.getByRole('dialog', { name: /Vex/ })).toBeVisible();
  await page.waitForTimeout(600);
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

test('plate', async ({ page }) => {
  const profile = colony('2', 57);
  if (profile.run !== null) { profile.run.shipped = 238; profile.run.rocks[0].stores.ember = 5; }
  await carryOn(page, profile);
  await page.getByRole('button', { name: 'Trade' }).tap();
  await page.getByTestId('load-all').tap({ timeout: 30_000 });
  await expect(page.getByTestId('onward')).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(500);
  await snap(page, 'plate');
});

/** The third contract, once a freighter goes to and fro between two rocks. */
function belt(day: number): Profile {
  const profile: Profile = { ...newProfile(7), contract: '3a', path: ['1', '2'], flown: true, heard: allHeard('3a') };
  const run = deal(profile);
  settle(run, SENSIBLE, Math.round((day - 1) * DAY));
  run.rocks.forEach((rock) => { rock.alert = false; });
  run.finds.open = null;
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
  return { ...newProfile(7), contract: '3a', path: ['1', '2'], plates: [1, 2], flown: true, quickBest: { ring: 9, core: 11 }, quickRun: seen.late };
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
  return { ...newProfile(7), contract: '3a', path: ['1', '2'], plates: [1, 2], flown: true, quickRun: seen.moment };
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

/** Every call of a contract, and every clue, so that none comes up over the picture. */
const allHeard = (contract: StoryContractId): string[] => [...CONTRACT_STORY[contract].opening, ...CONTRACT_STORY[contract].mid, ...TRUTHS.flatMap(({ tell, falseTrail }) => [...tell.calls, ...falseTrail.calls])].map(({ id }) => id);
/** A contract with neighbours to talk to, played by somebody who does. */
function talking(contract: '3b' | '4', day: number): Profile {
  const profile: Profile = { ...newProfile(7), contract, path: ['1', '2'], plates: [1, 2], flown: true, heard: allHeard(contract) }, run = deal(profile);
  play(run, contract === '4' ? GOOD_TURRETS : BALANCED, 0.5, true, Math.round((day - 1) * DAY), contract === '4' ? talker(MIX, false) : FILLER);
  run.rocks[0].alert = false;
  return { ...profile, run };
}

test('choice', async ({ page }) => {
  await open(page, { ...newProfile(7), contract: '2', path: ['1', '2'], plates: [1, 2], flown: true });
  await page.getByTestId('start').tap();
  await page.getByRole('button', { name: /The long haul/ }).tap();
  await page.waitForTimeout(700);
  await snap(page, 'choice');
});

test('comms', async ({ page }) => {
  await carryOn(page, talking('3b', 32), false);
  await page.getByRole('button', { name: 'Comms', exact: true }).tap();
  await page.waitForTimeout(900);
  await snap(page, 'comms');
});

test('demand', async ({ page }) => {
  const profile = talking('4', 60), { run } = profile, waits = (): boolean => run?.relations.calls.some(({ about }) => about === 'demand') ?? true;
  if (run === null) throw new Error('Nobody to ask');
  while (!waits() && run.result === null) step(run);
  run.credits = 640;
  await carryOn(page, profile, false);
  await page.getByRole('button', { name: 'Comms', exact: true }).tap();
  await page.getByRole('button', { name: 'Answer' }).first().tap();
  await page.waitForTimeout(900);
  await snap(page, 'demand');
});

const HOME = ['mine', 'mine', 'solar', 'habitat', 'solar', 'mine', 'water', 'life', 'turret', 'habitat', 'solar', 'mine', 'solar', 'refinery'] as const satisfies readonly Kind[];
const ARMED = { '5a': [...HOME, 'habitat', 'mine', 'solar', 'turret', 'vault'], '5b': [...HOME, 'turret', 'solar', 'silo', 'silo', 'shield', 'solar', 'habitat', 'mine', 'turret'] } as const satisfies Readonly<Record<string, readonly Kind[]>>;
/** One of the two wars, once everything is built. */
function war(contract: '5a' | '5b', day: number): { profile: Profile; run: GameState } {
  const profile: Profile = { ...newProfile(7), contract, path: ['1', '2', '3a', '4'], plates: [1, 2, 3, 4], flown: true, heard: allHeard(contract) }, run = deal(profile);
  // Money is no object, and whatever is hit is mended.
  const mend = mason();
  play(run, ARMED[contract], 0.5, true, Math.round((day - 1) * DAY), besides((state) => { state.credits = Math.max(state.credits, 1500); mend(state); }));
  run.rocks[0].alert = false;
  run.relations.calls = [];
  return { profile: { ...profile, run }, run };
}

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

/** Tribunal, from the first moment that `is` one for a picture. */
function atTribunal(play: (watch: (state: GameState) => void) => unknown, is: (state: GameState) => boolean): Profile {
  const seen: { moment?: GameState } = {};
  play((state) => { if (seen.moment === undefined && is(state)) seen.moment = structuredClone(state); });
  if (seen.moment === undefined) throw new Error('It never came to that');
  seen.moment.rocks[0].alert = false;
  return { ...newProfile(7), contract: '7', path: ['1', '2', '3a', '4', '5b', '6'], plates: [1, 2, 3, 4, 5, 6], flown: true, named: 'nobody', heard: allHeard('7'), run: seen.moment };
}

test('sides', async ({ page }) => {
  await open(page, { ...newProfile(7), contract: '6', path: ['1', '2', '3a', '4', '5b'], plates: [1, 2, 3, 4, 5], flown: true, trust: { kryll: 1, hollum: 2, grund: 2 }, heard: allHeard('6').filter((id) => id !== '6-choose') });
  await page.getByTestId('start').tap();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.waitForTimeout(900);
  await snap(page, 'sides');
});

test('ram', async ({ page }) => {
  // Somebody strong enough to send ships and missiles out, seconds before we meet.
  const run = ready(9, { who: 'grund', strength: 5, engines: 3 });
  for (let age = 9; age <= 750; age += 9) fly(run, STEADY, age);
  await open(page, { ...newProfile(7), contract: '3a', path: ['1', '2'], flown: true, run });
  await page.getByTestId('start').tap();
  await page.getByTestId('go-on').tap();
  const button = await page.getByTestId('overburn').boundingBox(), touch = await page.context().newCDPSession(page);
  if (button === null) throw new Error('Nothing to hold');
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: button.x + button.width / 2, y: button.y + button.height / 2 }] });
  await expect(page.locator('.ram-top')).toContainText('Impact 6 s', { timeout: 30_000 });
  await snap(page, 'ram');
});

test('guard', async ({ page }) => {
  await carryOn(page, atTribunal((watch) => tribunal('steady', 'tell', 4, usual(4), watch), ({ court, rocks: [anvil], tick }) => court.phase === 'guard' && tick - court.since > 70 && anvil.ships.length > 6));
  await page.waitForTimeout(1500);
  await snap(page, 'guard');
});

test('money', async ({ page }) => {
  const profile = talking('4', 40);
  if (profile.run !== null) Object.assign(profile.run.rocks[0].stores, { greyline: 6, ember: 9 });
  await carryOn(page, profile, false);
  await page.getByRole('button', { name: /^Credits/ }).tap();
  await expect(page.locator('.sheet.money')).toBeVisible();
  await page.waitForTimeout(700);
  await snap(page, 'money');
});

test('plans', async ({ page }) => {
  const profile = talking('4', 14);
  if (profile.run !== null) { profile.run.credits = 620; profile.run.plans.owned = []; profile.run.plans.coming = []; }
  await carryOn(page, profile, false);
  await page.getByRole('button', { name: /^Twin turret/ }).tap();
  await page.waitForTimeout(700);
  await snap(page, 'plans');
});
