import { describe, expect, it } from 'vitest';
import { DAY } from '@game/content';
import { newGame } from '@game/newGame';
import { newBuilding } from '@game/state';
import { apply, step } from '@game/step';
import { SYSTEMS } from '@game/systems';
import { afterLoss, afterWin, deal, newCharter, newProfile, parseProfile, type Profile } from './profile';

describe('a profile', () => {
  it('comes back from a save with its contract half played', () => {
    const run = deal(newProfile(5));
    for (let n = 0; n < 500; n += 1) step(run);
    const saved = { ...newProfile(5), run };
    expect(parseProfile(JSON.stringify(saved))).toEqual(saved);
  });
  it('is refused when damaged, and keeps the rest when only the contract is', () => {
    expect(parseProfile('{"version":1')).toBeNull();
    expect(parseProfile('{"version":9,"seed":1}')).toBeNull();
    expect(parseProfile(null)).toBeNull();
    expect(parseProfile(JSON.stringify({ ...newProfile(5), licences: 2, run: { version: 2 } }))).toMatchObject({ licences: 2, run: null });
  });
  it('keeps what is good when single fields are damaged', () => {
    const good = { ...newProfile(5), contract: '2', plates: [1], best: { 1: 80 }, licences: 2, flown: true };
    const read = (damage: object): unknown => parseProfile(JSON.stringify({ ...good, ...damage }));
    for (const damage of [{ contract: 7 }, { contract: null }, { heard: null }, { heard: [4, null] }, { attempts: -1 }, { charter: 'x' }, { settings: { sound: 1 } }, { seed: null }, { run: [] }]) {
      expect(read(damage)).toMatchObject({ contract: '2', plates: [1], best: { 1: 80 }, licences: 2, flown: true, settings: { sound: true }, heard: [], attempts: 0, charter: 1, run: null });
    }
    expect(read({ plates: [1, 1, 9, null], best: { 1: 80, 2: 'x', 9: 4 }, licences: 99 })).toMatchObject({ plates: [1], best: { 1: 80 }, licences: 3 });
    expect(read({ plates: 'x', best: [], licences: null })).toMatchObject({ plates: [], best: {}, licences: 3 });
  });
  it('takes any contract the game can really save', () => {
    const run = newGame('2', 4), [anvil] = run.rocks;
    ['mine', 'vault', 'turret', 'shield'].forEach((kind, n) => {
      const cell = anvil.site.seams.findIndex((seam, c) => (kind === 'mine' ? seam === 'ember' : seam === null) && !anvil.site.craters.includes(c) && !anvil.buildings.some((b) => b.cell === c));
      anvil.buildings.push(newBuilding(run.nextId + n, kind as 'mine', cell, n * 60));
    });
    run.nextId += 4;
    run.credits = 50;
    apply(run, { type: 'loan' });
    const saved: Profile = { ...newProfile(5), contract: '2', run };
    const over = (): boolean => run.result !== null;
    let raided = false;
    while (!over() && run.tick < 110 * DAY) {
      step(run);
      raided ||= anvil.shots.length > 0;
      if (!over() && (run.tick % 97 === 0 || anvil.shots.length > 0)) expect(parseProfile(JSON.stringify(saved))?.run).toEqual(run);
    }
    expect(raided).toBe(true);
  });
  it('drops a contract with anything wrong in it, and nothing else', () => {
    const run = newGame('2', 4), [anvil] = run.rocks, [command] = anvil.buildings;
    const rock = (damage: object): object => ({ rocks: [{ ...anvil, ...damage }] });
    const filled = ['rules', ...SYSTEMS.flatMap(({ slice }) => slice?.name ?? [])];
    const bad: object[] = [
      ...Object.keys(run).filter((key) => key !== 'result' && !filled.includes(key)).map((key) => ({ [key]: null })),
      ...Object.keys(run).filter((key) => !filled.includes(key)).map((key) => ({ [key]: undefined })),
      ...Object.keys(anvil).filter((key) => key !== 'focus').map((key) => rock({ [key]: null })),
      ...Object.keys(anvil).map((key) => rock({ [key]: undefined })),
      { contract: '7' }, { contract: '1' }, { contract: 2 }, { result: 'draw' }, { raid: { sent: 4 } }, { raid: { sent: 0, coming: [{}] } }, { rules: { seats: 'x' } }, { relations: { trust: { kryll: 9 } } },
      { rocks: [] }, { rocks: [anvil, anvil] }, rock({ owner: 'kryll' }), rock({ buildings: [null] }), rock({ buildings: [] }), rock({ buildings: [{ ...command, kind: 'castle' }] }),
      rock({ buildings: [{ ...command, cell: 36 }] }), rock({ buildings: [command, command] }), rock({ ships: [{}] }), rock({ shots: [null] }), rock({ stores: {} }), rock({ people: -1 }),
      rock({ site: { ...anvil.site, seams: [] } }), { nextId: 1 }, { prices: { ...run.prices, ember: { level: 1, history: [] } } }, { tick: 0.5 }, { credits: 'lots' },
    ];
    for (const damage of bad) {
      const saved = { ...newProfile(5), contract: '2', plates: [1], run: { ...run, ...damage } };
      expect(parseProfile(JSON.stringify(saved)), JSON.stringify(damage)).toMatchObject({ contract: '2', plates: [1], run: null });
    }
  });
  it('fills in the rules and systems that a run was saved without', () => {
    const run = newGame('2', 4), { rules, belt, ...older } = run, { seats, ...fewer } = rules;
    expect([seats, belt]).toBeDefined();
    expect(parseProfile(JSON.stringify({ ...newProfile(5), contract: '2', run: { ...older, rules: fewer } }))?.run).toEqual(run);
  });
  it('deals the same gentle rock first, and new ones after that', () => {
    expect(deal(newProfile(1)).seed).toBe(deal(newProfile(2)).seed);
    expect(deal(afterLoss(newProfile(1))).seed).not.toBe(deal(newProfile(1)).seed);
  });
  it('deals a new rock every time, whether the last one was won or lost', () => {
    const seeds: number[] = [];
    let profile = newProfile(1);
    for (const won of [true, true, false, true, true, false, true]) {
      seeds.push(deal(profile).seed);
      profile = won ? afterWin(profile, profile.contract, 80) : afterLoss(profile);
    }
    expect(new Set(seeds).size).toBe(seeds.length);
  });
  it('costs a licence to lose, and keeps plates in a new charter', () => {
    const won = afterWin(newProfile(1), '1', 80);
    expect(won).toMatchObject({ contract: '2', plates: [1], best: { 1: 80 } });
    expect(afterWin(won, '1', 90).best[1]).toBe(80);
    expect(afterLoss(won).licences).toBe(2);
    expect(newCharter(afterLoss(won), 7)).toMatchObject({ licences: 3, contract: '1', plates: [1], charter: 2 });
  });
});
