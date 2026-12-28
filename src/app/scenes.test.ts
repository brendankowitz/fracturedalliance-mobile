import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { DAY } from '@game/content';
import { contractOf } from '@game/state';
import { taleFrom } from '@progress/address';
import { deal, lasting, newProfile, type Profile } from '@progress/profile';
import type { Heard, SceneId } from '@render/scenes/tell';
import { TELLINGS } from '@render/scenes/tellings';
import { Game } from './Game';
import { awaitsLight, HAS_SCENES, LIGHT, losesOdo, opens, PATIENCE, sceneIn, SAID, sceneStore, SEEN, Showing } from './scenes';
import { taleWords, loadTale } from './story/told';

/** A canvas that only keeps count, and a scene whose clock we wind ourselves. */
const stage = vi.hoisted((): { frame: (seconds: number) => void; lost: (lost: boolean) => void; did: string[]; comes: boolean; told: { id: string; age: number | null; hear: (sound: unknown) => void }[] } =>
  ({ frame: () => undefined, lost: () => undefined, did: [], comes: true, told: [] }));
vi.mock('@render/scenes/Told', () => ({ Told: class {
  age: number | null = stage.comes ? 0 : null;
  readonly failed = false;
  readonly id: string;
  readonly hear: (sound: unknown) => void;
  constructor(_app: unknown, _art: unknown, id: string, hear: (sound: unknown) => void) { this.id = id; this.hear = hear; stage.told.push(this); }
  get done(): boolean { return this.age !== null && this.age >= 12; }
  update(dt: number): void { if (this.age !== null) this.age += dt; }
} }));
vi.mock('@render/Stage', () => ({ Stage: { create: () => {
  const canvas = {
    scene: { draw: vi.fn(), events: vi.fn(), destroy: vi.fn() }, flight: null, finale: null, guest: null, shown: 'board' as string | null, leave: vi.fn(), warm: vi.fn(), hurry: vi.fn(), hold: vi.fn(), bring: vi.fn(),
    show: (name: string) => { canvas.shown = name; stage.did.push(name); }, dawn: () => { stage.did.push('dawn'); }, clear: () => { canvas.shown = null; }, showFlight: () => { stage.did.push('flight'); }, showGuest: (make: (app: null, art: null) => unknown) => { stage.did.push('scene'); make(null, null); },
    onGraphics: (change: (lost: boolean) => void) => { stage.lost = change; }, onFrame: (frame: (seconds: number) => void) => { stage.frame = frame; },
  };
  return Promise.resolve(canvas);
} } }));
beforeAll(loadTale, 60_000);
beforeEach(() => { vi.stubGlobal('matchMedia', () => Object.assign(new EventTarget(), { matches: false })); Object.assign(stage, { did: [], told: [], comes: true }); });

interface Phone { text: string | null }
async function on(phone: Phone): Promise<Game> {
  const game = new Game({ read: () => phone.text, write: (now) => { phone.text = now; } });
  game.attach(document.createElement('div'));
  await vi.waitFor(() => { expect(game.screen).toBe('title'); }, 10_000);
  stage.did = [];
  return game;
}
const wait = (seconds: number): void => { for (let n = 0; n < seconds * 20; n += 1) stage.frame(0.05); };
const kept = ({ text }: Phone): Profile => JSON.parse(text ?? '{}') as Profile;
const up = (id: SceneId, many = 1): Promise<void> => vi.waitFor(() => { expect(stage.told.map((told) => told.id)).toEqual(Array.from({ length: many }, () => id)); }, 10_000);

describe('the opening', () => {
  async function signed(phone: Phone = { text: null }): Promise<Game> { const game = await on(phone); game.play(); game.startCharter('union', false); return game; }
  it('comes before the first flight, once through, and the flight goes on where it ends', async () => {
    const game = await signed();
    await up('opening');
    expect([game.screen, game.showing?.said]).toEqual(['opening', '']);
    wait(2);
    expect(game.showing?.said).toContain('last crew');
    wait(9.8);
    expect(game.screen).toBe('opening');
    wait(0.4);
    expect([game.screen, game.showing]).toEqual(['flight', null]);
    // Nothing fades in between: the last moment of one is the first of the other.
    expect(stage.did).toEqual(['scene', 'flight']);
  });
  it('can be skipped from the first moment, even before its pictures are here', async () => {
    const game = await signed();
    expect(game.screen).toBe('opening');
    game.skip();
    expect(game.screen).toBe('flight');
    await new Promise((done) => { setTimeout(done, 50); });
    expect(stage.did).toEqual(['flight']);
    // There is nothing left to skip.
    game.skip();
    expect(game.screen).toBe('flight');
  });
  it('is not shown again to whoever left in the middle of it, nor to a later charter, nor to one that begins further on', async () => {
    const phone: Phone = { text: null };
    await signed(phone);
    await up('opening');
    expect(kept(phone)).toMatchObject({ charter: 1, captain: 'union', run: null, flown: false, heard: [HAS_SCENES] });
    const later = await on(phone);
    later.play();
    expect(later.screen).toBe('flight');
    later.landed();
    later.startCharter('smuggler', false);
    expect([later.screen, later.profile.charter]).toEqual(['flight', 2]);
    const first: Profile = { ...newProfile(3), tale: taleFrom(new URLSearchParams('tale=1'), 3).tale };
    expect([opens(first), opens({ ...first, contract: '3a' }), opens({ ...first, flown: true }), opens({ ...first, tale: null })]).toEqual([true, false, false, false]);
  });
  it('stands still without graphics, and gives way to the title', async () => {
    const game = await signed();
    await up('opening');
    wait(1);
    stage.lost(true);
    wait(20);
    expect([game.screen, stage.told[0]?.age?.toFixed(1)]).toEqual(['opening', '1.0']);
    stage.lost(false);
    game.carryOn();
    wait(1);
    expect(stage.told[0]?.age?.toFixed(1)).toBe('2.0');
    game.title();
    wait(20);
    expect([game.screen, game.showing]).toEqual(['title', null]);
  });
  it('keeps nobody waiting for pictures that do not come', async () => {
    stage.comes = false;
    const game = await signed();
    await up('opening');
    wait(PATIENCE - 0.5);
    expect(game.screen).toBe('opening');
    wait(1);
    expect(game.screen).toBe('flight');
  });
});

describe('the new light', () => {
  /** The first contract, a moment before the day of the call, with everything before it heard. */
  function before(change: Partial<Profile> = {}, days = LIGHT.day - 1 - 0.02): Phone {
    const profile: Profile = { ...taleFrom(new URLSearchParams('tale=1'), 3), flown: true, captain: 'union' }, run = deal(profile), { opening, mid } = taleWords().TALE_STORY['1'];
    run.tick = Math.round(days * DAY);
    run.raid.sent = contractOf(run).raids.length;
    const heard = [...['marlow', 'vex', 'odo', 'elder', 'wren'].map((who) => `captain-${who}`), ...[...opening, ...mid].map(({ id }) => id).filter((id) => id !== LIGHT.call)];
    return { text: JSON.stringify({ ...profile, run, heard, ...change }) };
  }
  async function played(phone: Phone): Promise<Game> { const game = await on(phone); game.play(); expect(game.screen).toBe('play'); game.session?.setSpeed(1); return game; }
  const seconds = 6;
  const untilScene = (game: Game): void => { for (let n = 0; n < seconds * 20 && game.screen === 'play'; n += 1) stage.frame(0.05); };
  it('lights up just before he calls about it, and the call waits behind it', async () => {
    const phone = before(), game = await played(phone);
    expect(game.session?.call).toBeNull();
    untilScene(game);
    expect(game.screen).toBe('scene');
    await up('halls');
    // Whoever leaves now has seen it, and loses no time of the contract by it.
    expect(kept(phone).heard).toContain(SEEN.halls);
    const { session } = game, tick = session?.state.tick;
    wait(5);
    expect([session?.state.tick, session?.call?.id]).toEqual([tick, LIGHT.call]);
    stage.did = [];
    wait(8);
    expect([game.screen, game.session === session, session?.call?.id, stage.did]).toEqual(['play', true, LIGHT.call, ['board', 'dawn']]);
  });
  /** Plays on until he calls, with the chance for a scene to come up at every step, also one that would be over by the time we look. */
  async function staysOnBoard(game: Game, seen = true): Promise<void> {
    const many = stage.told.length;
    for (let n = 0; n < seconds * 20 && game.session?.call?.id !== LIGHT.call; n += 1) { stage.frame(0.05); expect(game.screen).toBe('play'); }
    expect([game.session?.call?.id, game.showing]).toEqual([LIGHT.call, null]);
    // A scene is fetched before it is made.
    await new Promise((done) => { setTimeout(done, 50); });
    expect([game.screen, stage.told.length, game.session?.heard.includes(SEEN.halls)]).toEqual(['play', many, seen]);
  }
  it('is not shown again to who comes back', async () => {
    const phone = before(), game = await played(phone);
    untilScene(game);
    expect(game.screen).toBe('scene');
    await up('halls');
    await staysOnBoard(await played(phone));
  });
  it('is not shown again after a restart', async () => {
    const phone = before(), game = await played(phone);
    untilScene(game);
    await up('halls');
    game.skip();
    expect([game.screen, game.session?.call?.id]).toEqual(['play', LIGHT.call]);
    game.restart();
    // The new try, at the same moment as the one before.
    const again = kept(phone), mark = kept(before());
    expect(again.run?.tick).toBe(0);
    await staysOnBoard(await played({ text: JSON.stringify({ ...again, run: mark.run, heard: [...mark.heard, ...lasting(again.heard)] }) }));
  });
  it('is not shown late to who was past it before there were scenes', async () => { await staysOnBoard(await played(before({}, LIGHT.day + 3))); });
  it('still comes to who left on that day before he could call', async () => {
    // A raid, another call or a finger may have kept him waiting. Nobody has seen the halls yet.
    const phone = before({ heard: [...kept(before()).heard, HAS_SCENES] }, LIGHT.day - 0.5), game = await on(phone);
    game.play();
    expect([game.screen, game.session?.call?.id]).toEqual(['scene', LIGHT.call]);
    await up('halls');
    expect(kept(phone).heard).toContain(SEEN.halls);
    game.skip();
    expect([game.screen, game.session?.call?.id]).toEqual(['play', LIGHT.call]);
    game.session?.answer();
    game.title();
    // Whoever has heard him is past it, whatever the day.
    const heard = [...kept(before()).heard, HAS_SCENES, LIGHT.call], after = await on(before({ heard }, LIGHT.day - 0.5));
    after.play();
    expect([after.screen, after.session?.heard.includes(SEEN.halls)]).toEqual(['play', true]);
  });
  it('still waits in a later charter whose first try was lost before that day', async () => {
    const phone: Phone = { text: JSON.stringify({ ...kept(before()), run: null, heard: [], attempts: 5, path: ['1'], contract: '2' }) }, game = await on(phone);
    game.startCharter('smuggler', false);
    expect([game.profile.charter, game.profile.attempts, game.screen]).toEqual([2, 0, 'flight']);
    // The try is lost, and with it every call that is not kept for the charter.
    const signed = kept(phone), lost: Profile = { ...signed, flown: true, attempts: 1, heard: lasting([...signed.heard, '1-odo']) };
    expect(awaitsLight(lost, deal(lost), lost.heard)).toBe(true);
    const next = await played(before({ charter: 2, attempts: 1, heard: [...kept(before()).heard, ...lost.heard] }));
    untilScene(next);
    expect(next.screen).toBe('scene');
    await up('halls');
  });
  it('is left out in a try after a lost one, in a charter from before there were scenes', async () => { await staysOnBoard(await played(before({ attempts: 1 })), false); });
  it('is left out where nobody knows whether it was seen, and in the old story', () => {
    const profile = kept(before()), state = deal(profile);
    expect(awaitsLight(profile, state, [])).toBe(true);
    expect(awaitsLight({ ...profile, attempts: 1 }, state, [])).toBe(false);
    expect(awaitsLight({ ...profile, attempts: 1 }, state, [HAS_SCENES])).toBe(true);
    expect(awaitsLight({ ...profile, tale: null }, state, [])).toBe(false);
  });
});

describe('Odo\'s ship', () => {
  for (const contract of ['3a', '3b'] as const) it(`goes dark after the flight to ${contract}, and before the news of him`, async () => {
    const phone: Phone = { text: JSON.stringify({ ...taleFrom(new URLSearchParams(`tale=${contract}`), 3), contract, captain: 'union', run: null, flown: false, picks: 0 }) }, game = await on(phone);
    game.profile = { ...game.profile, blueprints: [] };
    expect(losesOdo(game.profile)).toBe(true);
    game.landed();
    expect(game.screen).toBe('scene');
    await up('odo');
    wait(2);
    expect(game.showing?.said).toContain('Uncle Odo');
    // Whoever leaves now comes back to the news.
    expect(kept(phone)).toMatchObject({ flown: true, run: null });
    const back = await on(phone);
    back.play();
    expect([back.screen, back.session?.call?.id]).toEqual(['play', '3-closed']);
    game.skip();
    expect(game.session?.call?.id).toBe('3-closed');
    // Not when it is begun again, nor in the next try.
    stage.told = [];
    game.restart();
    expect(game.screen).toBe('play');
    expect([losesOdo({ ...game.profile, run: null }), losesOdo({ ...game.profile, run: null, flown: false, tale: null }), losesOdo({ ...game.profile, run: null, flown: false, contract: '4' })]).toEqual([false, false, false]);
    expect(stage.told).toEqual([]);
  });
});

describe('each scene', () => {
  it.each(['opening', 'halls', 'odo'] as const)('%s is short, and is heard and read while it lasts', (id) => {
    const { seconds, dawns, fades, sounds } = TELLINGS[id];
    expect(seconds).toBeGreaterThanOrEqual(8);
    expect(seconds).toBeLessThanOrEqual(15);
    expect(dawns + fades).toBeLessThan(3);
    expect(sounds.every(({ at }: Heard) => at > 0 && at < seconds)).toBe(true);
    // Every line can be read: it stays for at least a second and a half for each eight words, and longer than a glance.
    for (const { from, to, text } of SAID[id]) { expect(to).toBeLessThan(seconds); expect(to - from).toBeGreaterThan(Math.max(2.5, text.split(' ').length * 0.35)); expect(text).not.toMatch(/boat|plate|Wren/i); }
  });
  it('says so when it cannot be drawn', () => {
    expect(new Showing('odo', () => undefined).step({ age: null, done: false, failed: true }, 0.01)).toEqual({ news: false, over: true });
  });
  it('can be looked at by its address, which keeps nothing', async () => {
    expect(['?scene=opening', '?scene=halls', '?scene=odo', '?scene=x', ''].map(sceneIn)).toEqual(['opening', 'halls', 'odo', null, null]);
    localStorage.clear();
    const store = sceneStore('?scene=odo&calm'), game = new Game(store);
    game.attach(document.createElement('div'));
    await vi.waitFor(() => { expect(game.screen).toBe('title'); }, 10_000);
    expect(game.calm).toBe(true);
    game.show('odo', () => { game.title(); });
    await up('odo');
    game.skip();
    expect([game.screen, localStorage.length]).toEqual(['title', 0]);
  });
});
