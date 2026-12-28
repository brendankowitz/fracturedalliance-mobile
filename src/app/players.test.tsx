/** Everybody who has played before the new story came, with saves that the released games wrote themselves: what the title says, where the big button leads, and what is kept. */
import { readFileSync } from 'node:fs';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { step } from '@game/step';
import { parseProfile, settle, type Profile, type ProfileStore } from '@progress/profile';
import { ArchiveScreen } from './components/Archive';
import { CaptainScreen } from './components/Captains';
import { Title } from './components/Screens';
import { Game, type Screen } from './Game';
import { loadTale } from './story/told';

vi.stubGlobal('matchMedia', () => Object.assign(new EventTarget(), { matches: false }));
vi.stubGlobal('ResizeObserver', class { observe = vi.fn(); disconnect = vi.fn(); });
beforeAll(loadTale);
afterEach(cleanup);

type Save = Omit<Partial<Profile>, 'version'> & { readonly version: number };
const read = (path: string): unknown => JSON.parse(readFileSync(path, 'utf8'));
const one = (name: string): Save => (read(`tests/balance/saves/${name}.json`) as { readonly save: Save }).save, two = read('tests/saves/version-2.json') as Record<string, Save>, three = read('tests/saves/version-3.json') as Record<string, Save>;
const some = (saves: Record<string, Save>, name: string): Save => { const save = saves[name]; if (save === undefined) throw new Error(`No save ${name}`); return save; };

/** A phone with this save on it. The first released game kept its own under another name. */
function phone(save: Save | string | null): { readonly game: Game; readonly store: ProfileStore; readonly now: () => Profile } {
  const text = save === null || typeof save === 'string' ? save : JSON.stringify(save), isOld = save !== null && typeof save === 'object' && save.version === 1;
  let kept = isOld ? null : text;
  const store: ProfileStore = { read: () => kept, readOld: () => (isOld ? text : null), write: (next) => { kept = next; } };
  return { game: new Game(store), store, now: () => { const profile = parseProfile(kept); if (profile === null) throw new Error('Nothing was saved'); return profile; } };
}
/** What the title says and what its big button is called. */
function titled(game: Game): readonly string[] {
  game.title();
  const { container, unmount } = render(<Title game={game} />), said = [...container.querySelectorAll('.foot .led p'), screen.getByTestId('start')].map(({ textContent }) => textContent);
  unmount();
  return said;
}
const FOR_EVER = ['plates', 'truthsSeen', 'endings', 'unlocks', 'best', 'quickBest', 'quickDay'] as const;

/** Name, save, what the title says, and where the big button leads. */
type Row = readonly [string, Save, readonly [string, string | RegExp, string], Screen];
const RUNS = (saves: Record<string, Save>, version: number, names: readonly string[]): readonly Row[] => names.map((name) => [`version ${version}, ${name}`, some(saves, name), [expect.stringMatching(/^Contract \d: /) as string, / day \d+\.$/, 'Carry on'], 'play']);
const MIDDLE: readonly Row[] = [
  ...(['first-minutes', 'owing', 'raid', 'tank'] as const).map((name): Row => [`version 1, ${name}`, one(name), [expect.stringMatching(/^Contract \d: /) as string, / day \d+\.$/, 'Carry on'], 'play']),
  ...RUNS(two, 2, ['mid-1', 'mid-2', 'mid-3a', 'mid-3b', 'mid-4', 'mid-5a', 'mid-5b']), ...RUNS(three, 3, ['mid-1', 'mid-2', 'mid-3a', 'mid-3b', 'mid-4', 'mid-5a', 'mid-5b', 'mid-6', 'mid-7', 'second-mid-1', 'second-mid-2']),
];
const BETWEEN: readonly Row[] = [
  ['version 1, between two tries', one('between'), ['Contract 1: ', / by day \d+\.$/, 'Start'], 'play'],
  ...([[2, two], [3, three]] as const).flatMap(([version, saves]): Row[] => [
    [`version ${version}, between 1 and 2`, some(saves, 'between-1-2'), ['Contract 2: ', 'A blueprint is waiting to be chosen.', 'Choose it'], 'blueprint'],
    [`version ${version}, before the third`, some(saves, 'fork-3'), ['Contract 3', 'Two contracts are waiting. You can take one.', 'Choose'], 'choice'],
    [`version ${version}, before the fifth`, some(saves, 'fork-5'), ['Contract 5', 'Two contracts are waiting. You can take one.', 'Choose'], 'choice'],
  ]),
  ['version 3, before somebody is named', some(three, 'naming'), ['Contract 7: ', 'Six plates are on the table. Somebody can be named.', 'Sit down'], 'name'],
  ['version 3, with no licence left', some(three, 'lost'), ['Contract 2: ', 'Your charter is over. There is always another.', 'See how it ended'], 'over'],
  ...(['ram', 'tell', 'sell'] as const).map((end): Row => [`version 3, after the ending ${end}`, some(three, `ended-${end}`), ['Contract 7: ', /: that is how it ended\.$/, 'See it again'], 'finale']),
];

describe('a charter that was under way', () => {
  it.each([...MIDDLE, ...BETWEEN])('stays in the old story, and loses nothing: %s', (_, save, [contract, line, button], leads) => {
    const { game, now } = phone(save), before = game.profile, said = titled(game);
    expect(before.tale).toBeNull();
    expect(said[0]).toEqual(typeof contract === 'string' ? expect.stringContaining(contract) : contract);
    expect(said[1]).toMatch(line);
    expect(said[2]).toBe(button);
    game.play();
    expect(game.screen).toBe(leads);
    // Everything that was in the save is still in it, and it is of this version from now on.
    const after = now();
    expect(after).toMatchObject({ version: 4, tale: null, contract: before.contract, path: before.path, licences: before.licences });
    if (save.version !== 1) for (const key of FOR_EVER) if (save[key] !== undefined) expect(after[key], key).toEqual(save[key]);
    if (save.run != null) {
      expect(game.session?.state).toMatchObject({ tick: save.run.tick, credits: save.run.credits, contract: before.contract, tale: null });
      expect(game.session?.stopped).toBe(true);
    }
  });
  it.each([...MIDDLE, ...BETWEEN])('is over once a new one begins, and nothing else is: %s', (_, save) => {
    const { game, now } = phone(save), before = game.profile;
    game.offerCharter(7);
    game.startCharter('union', false);
    expect(game.screen).toBe('flight');
    const after = now();
    expect(after).toMatchObject({ charter: before.charter + 1, contract: '1', path: [], run: null, licences: 3, tale: { kept: [], burned: [] } });
    for (const key of [...FOR_EVER, 'rock', 'settings'] as const) expect(after[key], key).toEqual(before[key]);
  });
  it.each([['mid-1', '1'], ['mid-4', '4'], ['mid-6', '7']] as const)('goes on to its next contract in the old story: %s', (name, next) => {
    const { profile } = phone(some(three, name)).game, { run } = profile;
    if (run === null) throw new Error('No run');
    for (let n = 0; n < 180; n += 1) step(run);
    const won = settle(profile, { ...run, result: 'won' }), { game } = phone(JSON.stringify(won));
    expect(game.profile).toMatchObject({ tale: null, contract: next === '1' ? '2' : next, path: [...profile.path, profile.contract] });
    expect(phone(JSON.stringify(settle(profile, { ...run, result: 'lost' }))).game.profile).toMatchObject({ tale: null, contract: profile.contract, licences: profile.licences - 1 });
  });
});

describe('whoever has begun no charter', () => {
  it.each([['nobody was here before', null], ['version 2', some(two, 'brand-new')], ['version 3', some(three, 'brand-new')], ['version 2 with an open belt', some(two, 'belt-only')], ['version 3 with an open belt', some(three, 'belt-only')]] as const)('is let into the new story: %s', (_, save) => {
    const { game, now } = phone(save), said = titled(game);
    expect(said[0]).toMatch(/^Contract 1: /);
    expect(said[2]).toBe('Start');
    game.play();
    expect(game.screen).toBe('captain');
    const { unmount } = render(<CaptainScreen game={game} />);
    // There is no old story to tell them about.
    expect(screen.queryByText(/new story/)).toBeNull();
    unmount();
    game.startCharter('union', false);
    expect(now()).toMatchObject({ charter: 1, contract: '1', tale: { kept: [] } });
    for (const key of FOR_EVER) if (save?.[key] !== undefined) expect(now()[key], key).toEqual(save[key]);
  });
  it.each([[2, two], [3, three]] as const)('goes on with the open belt of version %i, which knows no story', (_, saves) => {
    const save = some(saves, 'belt-only'), { game } = phone(save);
    game.title();
    game.offerBelt();
    expect([game.screen, game.offer]).toEqual(['belt', save.quickRun?.seed]);
    game.carryOnBelt();
    expect(game.session?.state).toMatchObject({ mode: 'quick', tick: save.quickRun?.tick, tale: null });
  });
});

it.each([['mid-1', false], ['mid-3a', false], ['mid-4', true], ['mid-7', true], ['ended-tell', true], ['second-mid-1', true]] as const)('lets whoever got to contract 4 skip the first two: %s', (name, may) => {
  const { game, now } = phone(some(three, name));
  game.offerCharter(7);
  render(<CaptainScreen game={game} />);
  expect(screen.queryByRole('button', { name: /^Start at contract 3/ }) !== null).toBe(may);
  screen.getByText(/new story/);
  game.startCharter('union', true);
  expect(now()).toMatchObject(may ? { contract: '2', path: ['1', '2'], picks: 2, tale: { kept: [1, 2] } } : { contract: '1', path: [], picks: 0, tale: { kept: [] } });
});

it('keeps what the old story found out as old talk, once the next charter has begun', () => {
  const { game } = phone(some(three, 'ended-tell')), shelves = (): readonly (string | null)[] => { const { container, unmount } = render(<ArchiveScreen game={game} />), names = [...container.querySelectorAll('.tabs button')].map(({ textContent }) => textContent); unmount(); return names; };
  expect(shelves()).toEqual(['Plates', 'Endings', 'Finds']);
  game.offerCharter(7);
  game.startCharter('union', false);
  expect(shelves()).toEqual(['Evidence', 'Finds', 'Old talk']);
});

describe('a damaged save', () => {
  it.each([['not to be read at all', '{"version":3,"contr'], ['empty', ''], ['of no version', '{}']])('that is %s begins as if nobody had been here', (_, text) => {
    const { game } = phone(text);
    expect(titled(game)[2]).toBe('Start');
    expect(game.profile).toMatchObject({ contract: '1', tale: { kept: [] } });
  });
  it.each([['a run that cannot be read', { run: { tick: 'late' } }, 'mid-4'], ['no truth', { truth: 'teapot' }, 'mid-4'], ['a contract nobody knows', { contract: '99' }, 'fork-3']] as const)('with %s keeps the rest, and stays in the old story', (_, bad, name) => {
    const save = some(three, name), { game } = phone(JSON.stringify({ ...save, ...bad }));
    titled(game);
    expect(game.profile).toMatchObject({ tale: null, path: save.path, plates: save.plates, licences: 3 });
  });
});

/** Two windows of one browser on the same save: ours, and one with the game as it was, which writes what version 3 writes. */
describe('with an older window open', () => {
  const told = (): void => { window.dispatchEvent(new Event('storage')); };
  it('takes over what was played there last', () => {
    const { game, store } = phone(some(three, 'between-1-2'));
    titled(game);
    store.write(JSON.stringify(some(three, 'mid-2')));
    told();
    expect(game.profile).toMatchObject({ tale: null, contract: '2', run: { tick: some(three, 'mid-2').run?.tick } });
  });
  it('lets a charter that was begun there be played to its end', () => {
    const { game, store, now } = phone(some(three, 'brand-new'));
    titled(game);
    store.write(JSON.stringify(some(three, 'mid-1')));
    told();
    game.play();
    expect(game.session?.state).toMatchObject({ tale: null, tick: some(three, 'mid-1').run?.tick });
    expect(now().tale).toBeNull();
  });
  it('does not let it write over a charter of the new story', () => {
    const { game, store, now } = phone(some(three, 'mid-2'));
    game.offerCharter(7);
    game.startCharter('union', false);
    // It was on its way before that one knew that the save is not its own any more.
    store.write(JSON.stringify(some(three, 'mid-2')));
    told();
    game.title();
    expect(now()).toMatchObject({ charter: 2, contract: '1', tale: { kept: [] } });
  });
  it('lets whoever forgets everything there begin with the new story', () => {
    const { game, store } = phone(some(three, 'mid-4'));
    titled(game);
    store.write(JSON.stringify({ ...some(three, 'brand-new'), cleared: 1 }));
    told();
    expect(titled(game)[2]).toBe('Start');
    expect(game.profile).toMatchObject({ contract: '1', plates: [], tale: { kept: [] } });
  });
});
