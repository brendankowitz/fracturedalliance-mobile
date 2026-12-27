/** Who calls in the new story, with which face, and that nothing of the old one is heard in it. */
import { render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { CONTRACTS, type ContractId } from '@game/contracts';
import { DAY } from '@game/content';
import { newGame } from '@game/newGame';
import { PLAIN } from '@game/rules';
import type { GameState } from '@game/state';
import { apply, step } from '@game/step';
import { NEW_TALE, type Tale } from '@game/tale';
import { newProfile } from '@progress/profile';
import { TALE_STORY } from '../../../story/tale/contracts';
import type { TruthId } from '../../../story/types';
import { Calling } from '../../components/Calling';
import { lookFor } from '../../components/glass/looks';
import { Game } from '../../Game';
import { relationsTells } from '../../tells/relations';
import { Session } from '../../Session';
import { nextCall } from '..';
import { loadTale } from '../told';
import { CLUES } from '../clues';
import { findCall } from '../finds';
import { quote, waitingCall } from '../people';
import { faceOf, rivalOf, shortOf, speakerOf } from '../who';
import { ORDERS } from '../../../story/tale/contract-5';
import { TALE_CALLS } from '.';

vi.stubGlobal('matchMedia', () => new EventTarget());
beforeAll(loadTale);
const IDS = Object.keys(CONTRACTS) as ContractId[];
const game = (contract: ContractId, tale: Tale | null = NEW_TALE): GameState => newGame(contract, 4, { ...PLAIN, tale });

it('knows when every call of the new story comes, and asks for none that is not written', () => {
  for (const id of IDS) {
    const { opening, mid } = TALE_STORY[id], written = [...opening, ...mid].filter((call) => !ORDERS.includes(call)).map((call) => call.id);
    expect(Object.keys(TALE_CALLS[id].when).sort(), id).toEqual(written.sort());
  }
});

describe('who is who', () => {
  const across = <T,>(tell: (at: { tale: Tale | null; contract: ContractId }) => T, tale: Tale | null = NEW_TALE): T[] => (['1', '2', '3a', '4', '5b', '6', '7'] as const).map((contract) => tell({ tale, contract }));
  it('changes as the new story goes on', () => {
    expect(across((at) => faceOf('odo', at))).toEqual(['odo', 'odo', 'odo-hiding', 'odo-hiding', 'odo-hiding', 'odo', 'odo']);
    expect(across((at) => speakerOf('marlow', at).from)).toEqual([...Array<string>(5).fill('Helion head office'), 'Your advisor', 'Your advisor']);
    // The harbour trusts us, whoever runs it.
    expect(across((at) => rivalOf('odo', at))).toEqual(['hollum', 'hollum', null, null, null, null, null]);
    expect(across((at) => rivalOf('wren', at))).toEqual([null, null, 'hollum', 'hollum', 'hollum', 'hollum', 'hollum']);
    expect(across((at) => shortOf('hollum', at))).toEqual(['Odo', 'Odo', ...Array<string>(5).fill('Wren')]);
  });
  it('is always the same in the old one', () => {
    expect(new Set(across((at) => [faceOf('odo', at), rivalOf('odo', at), shortOf('hollum', at), speakerOf('marlow', at).from].join(), null))).toEqual(new Set(['odo,hollum,Odo,Helion head office']));
  });
  it('is the same on the glass, which only the new story has', () => {
    expect(across((at) => lookFor({ who: 'odo' }, at))).toEqual(['odo', 'odo', 'hiding', 'hiding', 'hiding', 'odo', 'odo']);
    expect(across((at) => lookFor({ who: 'marlow' }, at))).toEqual([...Array<string>(5).fill('marlow'), 'advisor', 'advisor']);
    expect(across((at) => lookFor({ who: 'marlow' }, at), null)).toEqual(Array<string>(7).fill('marlow'));
    expect(lookFor({ who: 'odo', look: 'sos' }, { tale: NEW_TALE, contract: '3a' })).toBe('sos');
    expect([game('4'), game('4', null)].map((state) => new Session(state, [], true).glass)).toEqual([true, false]);
  });
  it('is Wren wherever the harbour says or does something', () => {
    const now = game('4'), before = game('4', null);
    for (const state of [now, before]) state.relations.calls.push({ id: 90, who: 'hollum', about: 'truceOffer', line: 0 });
    expect([waitingCall(now, 'hollum')?.who, waitingCall(before, 'hollum')?.who]).toEqual(['wren', 'odo']);
    expect(quote(now, 'hollum')).not.toBe('');
    const note = (state: GameState): string | null | undefined => relationsTells.notes?.trust?.({ type: 'trust', who: 'hollum', n: 1 }, state);
    expect([note(now), note(before)]).toEqual(['Wren trusts us more.', 'Odo trusts us more.']);
  });
});

describe('on the line', () => {
  function call(contract: ContractId, who: 'wren' | 'odo' | 'marlow'): void {
    render(<Calling session={new Session(game(contract), [], false, newProfile(3))} call={{ id: 'x', who, lines: ['Good evening.'], replies: [{ text: 'Hello', then: [] }] }} answer={() => undefined} />);
  }
  it('Wren has a face of his own, and trust from the day the harbour is his', () => {
    call('4', 'wren');
    expect(screen.getByRole('dialog', { name: 'Call from Wren' }).querySelector('.of-wren')).not.toBeNull();
    screen.getByText('The harbour');
    expect(screen.getByRole('dialog').querySelector('.mood')).not.toBeNull();
  });
  it('Odo is seen in his blanket while he hides, and nobody counts his trust', () => {
    call('4', 'odo');
    expect(screen.getByRole('dialog').querySelector('.of-odo-hiding')).not.toBeNull();
    expect(screen.getByRole('dialog').querySelector('.mood')).toBeNull();
  });
  it('Marlow has left head office', () => { call('6', 'marlow'); screen.getByText('Your advisor'); });
});

describe('nothing of the old story', () => {
  /** Whatever rings in the first days of a contract, when everything is answered with its last reply. */
  function rung(contract: ContractId, tale: Tale | null, truth: TruthId): string[] {
    const state = game(contract, tale), heard: string[] = [], charter = { truth, path: ['1', '2'] as const, before: null };
    while (state.tick < 75 * DAY && state.result === null) {
      for (let call = nextCall(state, heard, charter); call !== null; call = nextCall(state, heard, charter)) {
        heard.push(call.id);
        for (const command of call.replies.at(-1)?.then ?? []) apply(state, command);
        if (heard.length > 200) throw new Error(`${call.id} rings for ever`);
      }
      step(state);
    }
    return heard;
  }
  const old = (id: string): boolean => id in CLUES || id.startsWith('hint-') || id.startsWith('before-');
  it.each(['3a', '3b', '4'] as const)('is heard in contract %s, whatever the truth would have been', (contract) => {
    // The same days do give it away in the old one.
    expect(rung(contract, null, 'clerk').some(old)).toBe(true);
    for (const truth of ['engineer', 'clerk', 'seller', 'vote', 'prospectus', 'family'] as const) expect(rung(contract, NEW_TALE, truth).filter(old), truth).toEqual([]);
  });
  it('is promised by what the crew find', () => {
    const letters = (tale: Tale | null): string => { const state = game('4', tale); state.finds.open = { id: 'letters', rock: 3 }; return JSON.stringify(findCall(state, 'clerk')); };
    expect(letters(null)).toMatch(/Read them for clues.*Hand them to Odo/);
    expect(letters(NEW_TALE)).toMatch(/Keep the stamps.*Hand them to Wren/);
  });
  it('is hinted at by papers that the crew find. They are worth something to a collector', () => {
    const read = (tale: Tale | null): object => { const state = game('4', tale), { credits } = state; apply(state, { type: 'effect', rock: 0, effect: { plateHint: true } }); return { hinting: state.finds.hinting, credits: state.credits - credits }; };
    expect([read(null), read(NEW_TALE)]).toEqual([{ hinting: true, credits: 0 }, { hinting: false, credits: 40 }]);
  });
  it('comes back when everything is forgotten', () => {
    let text = JSON.stringify({ ...newProfile(3), tale: { ...NEW_TALE, burned: [1] } });
    const played = new Game({ read: () => text, write: (now) => { text = now; } });
    played.clear();
    expect(played.profile.tale).toEqual(NEW_TALE);
  });
});
