/** `?glass=<caller>`, or the id of any call or demand in the later contracts of the new story: the pane of glass over a rock at work, to look at. Nothing of the player's is read or saved. */
import { fits } from '@game/colony';
import { CELLS } from '@game/board';
import { BUILD_TICKS, DAY, type Kind } from '@game/content';
import type { ContractId } from '@game/contracts';
import { newGame } from '@game/newGame';
import { PLAIN } from '@game/rules';
import { newBuilding, type GameState } from '@game/state';
import { NEW_TALE, type Tale } from '@game/tale';
import { FETCHED, newProfile, type ProfileStore } from '@progress/profile';
import { Game } from '../../Game';
import { storyOf, type Call, type GlassLook } from '../../story';
import { toCall } from '../../story/call';
import { waitingCall } from '../../story/people';

const reply = (text: string, more: Partial<Call['replies'][number]> = {}): Call['replies'][number] => ({ text, then: [], ...more });
const SAMPLES: Readonly<Partial<Record<GlassLook | 'demand' | 'find', Omit<Call, 'id'>>>> = {
  // The most that is ever said and asked at once.
  demand: {
    who: 'vex', waits: true, until: 'Answer by day 9, or it counts as a no.', lines: ['There is an unpaid fine for noise. It is thirty-one years old, and it has grown up.', 'This court would like it settled before anybody has to come and look at you.'],
    replies: [reply('Pay the fine', { likely: 'Costs 40 credits. Vex trusts us a little more.', cost: [{ credits: -40 }] }), reply('Send crates instead', { likely: 'Costs 10 greyline. Vex trusts us as before.' }), reply('We make no noise', { likely: 'Costs 1 trust with Vex. Two more ships in the next raid.' })],
  },
  find: { who: 'crew', scene: { art: 'find-ferry', title: 'A ferry with its lights on', where: 'Rock 4' }, lines: ['The lights are on, and nobody is in. There is a queue painted on the floor.'], replies: [reply('Go aboard'), reply('Leave it there')] },
  vex: { who: 'vex', lines: ['Your existence was not applied for.', 'This court will attack on day 9. You will find the notice attached. It is a very good notice.'], replies: [reply('Pay the fine', { likely: 'Costs 40 cr. Vex trusts you a little more.', cost: [{ credits: -40 }] }), reply('I will see you on day 9', { likely: 'Costs nothing. Vex sends 2 more ships.' })] },
  odo: { who: 'odo', lines: ['My friend! You are new. How wonderful. Nobody here is angry with you yet.', 'I have sent you a present. It is mostly my own old stock.'], replies: [reply('You are very kind')] },
  elder: { who: 'elder', lines: ['You are digging quickly. The rock has been here for a long time. It can wait for lunch.'], replies: [reply('Lunch sounds good'), reply('I have a deadline')] },
  wren: { who: 'wren', lines: ['Good morning, captain. He means Tuesday.', 'I have taken the liberty of correcting your delivery times.'], replies: [reply('Thank you, Wren')] },
  hiding: { who: 'odo', look: 'hiding', lines: ['I have put your tins in order of friendliness.', 'You are out of soup. I do not know how that happened.'], replies: [reply('Welcome aboard')] },
  advisor: { who: 'marlow', look: 'advisor', lines: ['I have resigned. I was not asked to. It was lovely.'], replies: [reply('Welcome aboard')] },
  crew: { who: 'crew', lines: ['We are all here, captain. We have put the kettle on.'], replies: [reply('Lovely')] },
  marlow: { who: 'marlow', lines: ['Good news, captain! Head office has noticed you.', 'That is also the bad news.'], replies: [reply('How do they sound?')] },
  news: { who: 'crew', look: 'news', news: { of: 'motkaj', headline: 'Uncle Odo', under: 'Ship destroyed. No survivors.' }, lines: ['The harbour is closed until further notice. Wren asks everybody to stay calm, and to queue on the left.'], replies: [reply('Turn it off')] },
  sos: { who: 'odo', look: 'sos', rings: true, voiced: ['sos-dead', 'sos-fetched'], lines: ['My friend. I am told I am dead.', 'I would like to be fetched before it is true.'], replies: [reply('I am on my way')] },
  somebody: { who: 'somebody', rings: true, lines: ['Hello? We were told, a long time ago, that there was no answer.', 'Is anybody there?'], replies: [reply('Yes. We are here.')] },
  recording: { who: 'crew', look: 'recording', lines: ['“Can we stop? I can stop mine. I cannot stop seven.”', 'Nobody answers.'], replies: [reply('Play it again'), reply('Keep it safe')] },
};
const DEMAND = 'vex-';
const LATER = ['3a', '3b', '4', '5a', '5b', '6', '7'] as const;
const BUILT: readonly Kind[] = ['mine', 'mine', 'mine', 'solar', 'solar', 'solar', 'habitat', 'habitat', 'life', 'refinery', 'water', 'popgun'];

function atWork(contract: ContractId, tale: Tale | null): GameState {
  const state = newGame(contract, 11, { ...PLAIN, tale }), [anvil] = state.rocks;
  BUILT.forEach((kind, n) => {
    const open = Array.from({ length: CELLS }, (_, cell) => cell).filter((cell) => fits(state, anvil, kind, cell)), cell = open[(n * 5) % open.length];
    if (cell !== undefined) anvil.buildings.push(newBuilding(100 + n, kind, cell, BUILD_TICKS));
  });
  // Enough for every answer that costs crates.
  anvil.stores.ember = 10;
  state.nextId = 200;
  state.tick = 6 * DAY;
  // The last of their trust is what takes the most words to lose.
  if (tale !== null) state.relations.trust = { kryll: 1, hollum: 1, grund: 1 };
  return state;
}

/** One of Vex's demands, as it is met under Comms while there is a truce to lose. */
function demanded(state: GameState, asked: string): Call | null {
  const { relations } = state;
  Object.assign(relations.demands, { made: Number(asked.slice(DEMAND.length)), due: state.tick + 6 * DAY });
  relations.truce.kryll = state.tick + 30 * DAY;
  relations.calls = [{ id: 90, who: 'kryll', about: 'demand', line: 0 }];
  return waitingCall(state, 'kryll', [FETCHED]);
}

/** The game with somebody on the line, or null when nobody is asked for. They call again a moment after they are gone. */
export function glassGame(search: string): Game | null {
  const asked = new URLSearchParams(search).get('glass'), sample = asked === null ? undefined : SAMPLES[asked as keyof typeof SAMPLES];
  if (asked === null) return null;
  // Whatever is asked for twice in a contract is the same call, so the first will do.
  const contract = sample !== undefined ? '2' : LATER.find((id) => asked.startsWith(id)) ?? (asked.startsWith('5') || asked.startsWith('rec-4') ? '5a' : asked.startsWith('rec-') || asked.startsWith(DEMAND) ? '4' : '3a'), tale = sample === undefined ? NEW_TALE : null;
  let text: string | null = JSON.stringify({ ...newProfile(11), captain: 'union', tale, contract, path: ['1'], flown: true, run: atWork(contract, tale), heard: ['notice', 'guard'] });
  const store: ProfileStore = { read: () => text, write: (next) => { text = next; } };
  const game = new Game(store), quiet = game.watch(() => {
    if (game.screen === 'title') { game.play(); return; }
    const { session } = game;
    if (session === null) return;
    quiet();
    const story = tale === null ? null : storyOf(session.state), written = story === null ? undefined : [...story.opening, ...story.mid].find(({ id }) => id === asked), what = sample ?? (asked.startsWith(DEMAND) ? demanded(session.state, asked) : written === undefined ? null : toCall(session.state, written));
    if (what === null) return;
    const call = (): void => { session.glass = true; session.call = { ...what, id: `glass-${String(Date.now())}` }; session.changed(); };
    let next = 0;
    session.watch(() => { if (session.call === null && next === 0) next = window.setTimeout(() => { next = 0; call(); }, 3000); });
    call();
  });
  return game;
}
