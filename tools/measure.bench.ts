/**
 * Plays recorded scenes of the built game with the processor slowed down, and prints what each frame costs.
 *
 * Nothing is painted, because a browser without a screen would do it in software and hide everything else. So this is the
 * work of the processor alone. Compare two versions on one machine rather than believe a number.
 */
import { expect, test, type Page } from '@playwright/test';
import { DAY } from '../src/game/content';
import { hauler } from '../src/game/trade';
import type { GameState } from '../src/game/state';
import { CONTRACT_STORY } from '../src/story/contracts';
import { deal, newProfile, type Profile } from '../src/progress/profile';
import { MOST_SHIPS } from '../src/game/fleet';
import { launch } from '../src/game/raid';
import { COLONY, gunner, SILOS } from '../tests/balance/captain';
import { besides, GUARDED, play } from '../tests/balance/player';
import { HABITS, playBelt } from '../tests/balance/quick';
import { SENSIBLE, settle } from '../tests/balance/settler';

const KEY = 'fractured-alliance.profile.2', SLOWED = [4, 6], SECONDS = 8, MINUTES = Number(process.env['MINUTES'] ?? 10);

/** What the page keeps count of. It runs before the game, and wraps what the game asks of the browser. */
interface Meter {
  /** The milliseconds of work in each frame, with the panels laid out, and how often it asked the graphics chip to draw. */
  frames: number[]; draws: number[];
  textures: () => { bytes: number; largest: string[] };
  /** Plays on without painting, as fast as it can, by a clock of its own with 60 frames to the second. */
  run: (seconds: number) => Promise<void>;
}
declare global { interface Window { meter: Meter } }
function meter(): void {
  const held = new Map<WebGLTexture, { bytes: number; name: string }>(), buffers = new Map<WebGLRenderbuffer, number>();
  const gl = WebGL2RenderingContext.prototype, realNow = performance.now.bind(performance), realFrame = window.requestAnimationFrame.bind(window);
  let bound: WebGLTexture | null = null, buffer: WebGLRenderbuffer | null = null, count = 0, still = false, ahead = 0;
  let waiting: { id: number; call: FrameRequestCallback }[] = [], ids = 0;
  const wrap = (name: string, around: (real: (...args: unknown[]) => unknown, args: unknown[]) => unknown): void => {
    const target = gl as unknown as Record<string, (...args: unknown[]) => unknown>, real = target[name];
    if (real !== undefined) target[name] = function (this: unknown, ...args: unknown[]) { return around(real.bind(this), args); };
  };
  for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) wrap(name, (real, args) => { count += 1; return still ? undefined : real(...args); });
  wrap('bindTexture', (real, args) => { bound = args[1] as WebGLTexture | null; return real(...args); });
  wrap('texImage2D', (real, args) => {
    const source = args.at(-1) as { width?: number; height?: number; src?: string } | null, sized = args.length > 6;
    const width = sized ? Number(args[3]) : source?.width ?? 0, height = sized ? Number(args[4]) : source?.height ?? 0;
    if (bound !== null && args[1] === 0) held.set(bound, { bytes: width * height * 4, name: source?.src?.split('/').at(-1) ?? 'made here' });
    return real(...args);
  });
  wrap('deleteTexture', (real, args) => { held.delete(args[0] as WebGLTexture); return real(...args); });
  wrap('bindRenderbuffer', (real, args) => { buffer = args[1] as WebGLRenderbuffer | null; return real(...args); });
  wrap('renderbufferStorage', (real, args) => { if (buffer !== null) buffers.set(buffer, Number(args[2]) * Number(args[3]) * 4); return real(...args); });
  wrap('renderbufferStorageMultisample', (real, args) => { if (buffer !== null) buffers.set(buffer, Number(args[1]) * Number(args[3]) * Number(args[4]) * 4); return real(...args); });
  wrap('deleteRenderbuffer', (real, args) => { buffers.delete(args[0] as WebGLRenderbuffer); return real(...args); });

  performance.now = () => realNow() + ahead;
  const turn = (): void => { const now = waiting; waiting = []; for (const { call } of now) call(performance.now()); };
  window.requestAnimationFrame = (call) => { ids += 1; waiting.push({ id: ids, call }); if (waiting.length === 1 && !still) realFrame(frame); return ids; };
  window.cancelAnimationFrame = (id) => { waiting = waiting.filter((one) => one.id !== id); };
  function frame(): void { if (!still) turn(); }
  window.meter = {
    frames: [], draws: [],
    textures: () => {
      const all = [...held.values()].sort((a, b) => b.bytes - a.bytes);
      return { bytes: [...all.map(({ bytes }) => bytes), ...buffers.values()].reduce((a, b) => a + b, 0), largest: all.slice(0, 40).map(({ name, bytes }) => `${name} ${(bytes / 1e6).toFixed(1)}`) };
    },
    async run(seconds) {
      this.frames = []; this.draws = [];
      still = true;
      for (let n = 0; n < seconds * 60; n += 1) {
        const from = realNow();
        count = 0;
        ahead += 1000 / 60;
        turn();
        // React answers in a microtask of its own, which was asked for before this one.
        await Promise.resolve();
        document.body.getBoundingClientRect();
        const took = realNow() - from;
        this.frames.push(took); this.draws.push(count);
        // Only our own clock counts.
        ahead -= took;
        if (n % 30 === 0) { const left = realNow(); await new Promise((next) => { setTimeout(next, 0); }); ahead -= realNow() - left; }
      }
      still = false;
      realFrame(frame);
    },
  };
}

/** The run of somebody who bought the plans long ago. Without them the money goes on pop guns, and no big barrage is ever launched. */
function withPlans(profile: Profile): GameState {
  const run = deal(profile);
  run.plans.owned = ['turret'];
  return run;
}
/** A big, armed colony in the second contract. */
function colony(change: (run: GameState) => void = () => undefined): Profile {
  const profile: Profile = { ...newProfile(7), contract: '2', path: ['1'], plates: [1], flown: true, heard: ['hello', 'hauler', 'grow', 'picture', 'notice', 'guard', 'first', 'second'] }, run = withPlans(profile);
  play(run, GUARDED, 0.5, true, 84 * DAY);
  run.shipped = 0;
  run.rocks[0].alert = false;
  change(run);
  return { ...profile, run };
}
function map(): Profile {
  const profile: Profile = { ...newProfile(7), contract: '3a', path: ['1', '2'], plates: [1, 2], flown: true, heard: ['3a-hello', '3a-scout', '3a-wave', '3a-found', '3a-settled', '3a-offer', '3a-late'] }, run = deal(profile);
  settle(run, SENSIBLE, 44 * DAY);
  run.finds.open = null;
  return { ...profile, run };
}
function belt(): Profile {
  const habit = HABITS[3], seen: { late?: GameState } = {};
  if (habit === undefined) throw new Error('Nobody to play');
  playBelt(27_142, habit, {}, (state) => { if (state.quick.hauler === 9 && hauler(state).docked && state.quick.call === null && state.finds.open === null && state.quick.gifts.length === 0) seen.late ??= structuredClone(state); });
  if (seen.late === undefined) throw new Error('The round never got that far');
  return { ...newProfile(7), contract: '3a', path: ['1', '2'], plates: [1, 2], flown: true, quickRun: seen.late };
}
/** Contract 5, with every call answered. */
const war = (contract: '5a' | '5b'): Profile => ({ ...newProfile(7), contract, path: ['1', '2', '3a', '4'], plates: [1, 2, 3, 4], flown: true, heard: [...CONTRACT_STORY[contract].opening, ...CONTRACT_STORY[contract].mid].map(({ id }) => id) });
/** Six ships of each side over a big colony. */
function battle(): Profile {
  const profile = war('5a'), run = withPlans(profile);
  play(run, COLONY, 0.5, true, 60 * DAY);
  const [anvil] = run.rocks;
  anvil.ships.length = 0;
  run.fleet.ships = Array.from({ length: MOST_SHIPS }, (_, n) => ({ id: run.nextId + n, name: `Ship ${n}`, hull: n === 0 ? 'bastion' : 'fighter', parts: ['gun', 'rack'], whole: 1, at: 0, ready: 0, stays: false, flown: false }));
  run.nextId += MOST_SHIPS;
  launch(run, anvil, { who: 'kryll', ships: 6, volleys: 9 }, []);
  return { ...profile, run };
}
/** The biggest barrage of scatter warheads, as it leaves the silos or just before it comes down. */
function barrage(when: 'leaves' | 'lands'): Profile {
  const profile = war('5b'), run = withPlans(profile), plan = gunner(['scatter'], ['scatter'], { waits: 18 }), seen: { size: number; run?: GameState } = { size: 0 };
  play(run, SILOS, 0.5, true, 140 * DAY, besides((state) => {
    plan(state);
    const salvo = state.barrage.salvos.find(({ side }) => side === 'us'), journey = state.belt.journeys.find(({ id }) => id === salvo?.id);
    if (salvo === undefined || journey === undefined || salvo.size <= seen.size || (when === 'lands' && journey.due - state.tick > 90)) return;
    const run = structuredClone(state);
    // On few buildings only: six would win the contract, and the game would be over in the middle of it.
    for (const later of run.belt.journeys) if (later.kind === 'missiles' && later.id === salvo.id) Object.assign(later.load, { shots: later.load.shots.map((shot, n, all) => ({ ...shot, cell: all[n % 3]?.cell ?? shot.cell })) });
    Object.assign(seen, { size: salvo.size, run });
  }, true));
  if (seen.run === undefined) throw new Error('Nothing was ever launched');
  return { ...profile, run: seen.run };
}
const go = async (page: Page): Promise<void> => { await page.getByRole('button', { name: 'Go', exact: true }).tap(); };
const carryOn = async (page: Page): Promise<void> => { await page.getByTestId('start').tap(); await go(page); };

/** Some calls come with the first look at a colony this old. */
const answer = async (page: Page): Promise<void> => {
  await page.getByTestId('start').tap();
  await page.waitForTimeout(1000);
  while (await page.getByTestId('answer').count() > 0) { await page.getByTestId('answer').first().tap(); await page.waitForTimeout(300); }
};
const missiles = async (page: Page): Promise<void> => { await answer(page); await page.getByRole('button', { name: /^Missiles/ }).tap(); await go(page); };

interface Recorded { readonly profile?: () => Profile; readonly start: (page: Page) => Promise<void> }
const SCENES: Readonly<Record<string, Recorded>> = {
  title: { start: () => Promise.resolve() },
  rest: { profile: () => colony(), start: carryOn },
  raid: { profile: () => colony((run) => { run.raid.coming.push({ who: 'kryll', rock: 0, ships: 6, volleys: 9, due: run.tick + 30 }); }), start: async (page) => { await carryOn(page); await page.waitForTimeout(5000); } },
  map: { profile: map, start: async (page) => { await carryOn(page); await page.getByRole('button', { name: 'Scan' }).tap(); } },
  belt: { profile: belt, start: async (page) => { await page.getByRole('button', { name: 'Open belt' }).tap(); await page.getByTestId('belt-on').tap(); await go(page); } },
  battle: { profile: battle, start: async (page) => { await answer(page); await page.getByRole('button', { name: 'Fleet' }).tap(); await go(page); await page.waitForTimeout(3000); } },
  launch: { profile: () => barrage('leaves'), start: missiles },
  strike: { profile: () => barrage('lands'), start: missiles },
  trade: {
    profile: () => colony((run) => { Object.assign(run.rocks[0].stores, { greyline: 400, ember: 400, verdite: 400, nightglass: 400 }); while (!hauler(run).docked) run.tick += 1; }),
    start: async (page) => { await carryOn(page); await page.getByRole('button', { name: 'Trade' }).tap(); await page.getByRole('button', { name: 'Load Ember' }).dispatchEvent('pointerdown'); },
  },
};

const at = (sorted: readonly number[], part: number): string => (sorted[Math.floor(sorted.length * part)] ?? 0).toFixed(1);
const spread = (list: readonly number[]): string => { const sorted = [...list].sort((a, b) => a - b); return `${at(sorted, 0.5)} / ${at(sorted, 0.95)}`; };
/** Slowing down is done by stopping now and then, which the average sees better than the middle does. */
const mean = (list: readonly number[]): string => (list.reduce((a, b) => a + b, 0) / Math.max(1, list.length)).toFixed(1);

for (const [name, { profile, start }] of Object.entries(SCENES)) test(name, async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(meter);
  if (profile !== undefined) await page.addInitScript(([key, save]) => { localStorage.setItem(key, save); }, [KEY, JSON.stringify(profile())] as const);
  const wire = await page.context().newCDPSession(page), row = [name.padEnd(6)];
  for (const rate of SLOWED) {
    // Each speed from the same beginning, or the raid would be over by the second.
    await page.goto('/');
    await expect(page.getByTestId('start')).toBeVisible({ timeout: 60_000 });
    await start(page);
    await page.waitForTimeout(1500);
    await wire.send('Emulation.setCPUThrottlingRate', { rate });
    await page.evaluate((seconds) => window.meter.run(seconds), SECONDS);
    await wire.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    const { frames, draws } = await page.evaluate(() => ({ frames: window.meter.frames, draws: window.meter.draws }));
    row.push(`${rate}x ${spread(frames)} ms, mean ${mean(frames)}`, `draws ${spread(draws)}`);
    if (process.env['SHOTS'] !== undefined && rate === 4) await page.screenshot({ path: `${process.env['SHOTS']}/${name}.png` });
    // Somebody calling, or a lost colony, would make a pretty number of nothing.
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.locator('main')).toHaveAttribute('data-screen', name === 'title' ? 'title' : 'play');
  }
  const textures = await page.evaluate(() => window.meter.textures()), heap = async (): Promise<string> => {
    await wire.send('HeapProfiler.collectGarbage');
    return ((await wire.send('Runtime.getHeapUsage')).usedSize / 1e6).toFixed(1);
  };
  const before = await heap();
  await page.evaluate((minutes) => window.meter.run(minutes * 60), MINUTES);
  row.push(`textures ${(textures.bytes / 1e6).toFixed(0)} MB`, `heap ${before} MB, after ${MINUTES} minutes ${await heap()} MB`);
  const later = await page.evaluate(() => window.meter.textures());
  row.push(`textures then ${(later.bytes / 1e6).toFixed(0)} MB on ${await page.locator('main').getAttribute('data-screen') ?? '?'}`);
  console.log(`\n${row.join(' | ')}\n  ${textures.largest.filter((line) => Number(line.split(' ')[1]) > 0.9).join(', ')}`);
  expect(errors).toEqual([]);
});
