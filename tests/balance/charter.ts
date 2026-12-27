/**
 * A whole charter of the new story, from its first call to its last word: every contract played by the game's own commands,
 * every call answered, and the profile carried on through a save, as the app does it. What was said is written down in the
 * order in which a player gets to hear it. `charter.test.ts` says how to have it all written to files.
 */
import { loadedNow } from '@game/barrage';
import { CELLS, ENGINE_CELLS } from '@game/board';
import { canBuild } from '@game/colony';
import { DAY, TICKS_PER_SECOND, type Kind } from '@game/content';
import { contractOf, dayOf, finished, underAttack, type Colony, type GameState } from '@game/state';
import { contractsOf, type ContractId } from '@game/contracts';
import { shutBecause, type End } from '@game/harbour';
import { RIVALS } from '@game/relations';
import { apply } from '@game/step';
import { undecided as cannot } from '@game/storm';
import { FURNACE_PAYS, NEW_TALE } from '@game/tale';
import { hasPlans } from '@game/turrets';
import {
  blueprintsFor, captainsFor, choicesOf, choose, conditionOf, deal, decide, fetched, hearNews, isParting, lastingNames, LICENCES, mustFetch, newCharter, newProfile, newsHeard, parseProfile, pick, settle, undecided, type Profile,
} from '@progress/profile';
import { Voyage } from '../../src/app/flight';
import { Session } from '../../src/app/Session';
import { lastWord, type Call, type Reply } from '../../src/app/story';
import { waitingCall } from '../../src/app/story/people';
import { sceneFor } from '../../src/app/story/tale/hall';
import { taleWords } from '../../src/app/story/told';
import { speakerOf } from '../../src/app/story/who';
import type { Step } from '../../src/story/tale/court';
import type { Recording } from '../../src/story/tale/recordings';
import type { TaleSpeaker, TaleTalk } from '../../src/story/tale/types';
import { COLONY, SILOS } from './captain';
import { befriend } from './elder';
import { arrive } from './harbour';
import { GOOD, hold } from './line';
import { moveOn, warrior } from './paths';
import { FILLER, GOOD_TURRETS, MIX, talker, tendSecond } from './people';
import { BALANCED, gunsOf, GUARDED, neededFirst, planner, play, sellAll, worth } from './player';
import { SENSIBLE, settle as settler } from './settler';
import { commodore, storming, surveyor } from './stormer';

/** Everything that a charter can settle. */
export interface Road {
  readonly third: '3a' | '3b'; readonly fifth: '5a' | '5b'; readonly recordings: 'kept' | 'burned';
  readonly vex: 'asked' | 'stormed'; readonly elder: 'asked' | 'pushed'; readonly end: End;
  /** Hangs up on Odo's SOS for as long as the game allows it. */
  readonly late?: true;
}
/** Something that a player gets to read or hear. */
export interface Said { readonly contract: ContractId; /** Null between two contracts. */ readonly day: number | null; readonly id: string; readonly who: string; readonly lines: readonly string[]; /** What we said to that. */ readonly reply?: string | undefined }
/** Days without a call, a raid, or anything new built, mended, ordered or sent. The hauler does not count. */
export interface Quiet { readonly from: number; readonly to: number; readonly credits: readonly [from: number, to: number]; /** Cells on Anvil without a building at the end of it. */ readonly free: number }
export interface Leg {
  readonly contract: ContractId; readonly result: GameState['result']; readonly day: number;
  /** At the ordinary speed, without the time that the clock stands still for a call. */
  readonly minutes: number; readonly words: number;
  readonly credits: { readonly start: number; readonly end: number; readonly most: number; /** Every ten days. */ readonly by: readonly number[] };
  readonly quiet: readonly Quiet[];
}
export interface Charter { readonly profile: Profile; readonly said: readonly Said[]; readonly legs: readonly Leg[] }

/** Whoever has had nothing to do for so long notices: three quarters of a minute. */
const LONG = 8 * DAY;
/** No contract lasts so long, so that a script which waits for something that never comes ends all the same. */
const NEVER = 600 * DAY;
/** What goes up once a list is done, for as long as there is room and money. */
const MORE: readonly Kind[] = ['mine', 'refinery', 'mine', 'habitat', 'mine', 'vault', 'refinery', 'mine', 'habitat', 'turret', 'mine', 'mine'];
const longer = (list: readonly Kind[]): readonly Kind[] => [...list, ...MORE, ...MORE];

const wordsIn = ({ lines, reply = '' }: Said): number => [...lines, reply].join(' ').split(/\s+/).length;
/** Whatever changes when a player does something, or something is done to them. */
function doings(state: GameState): string {
  const ours = state.rocks.filter(({ owner }) => owner === 'us'), fought = state.rocks[0].ships.some(({ side }) => side !== 'us') || state.joining.run !== null || state.harbour.push !== undefined;
  return JSON.stringify([
    fought ? state.tick : 0, ours.map(({ buildings }) => buildings.map((b) => [b.id, b.kind, b.hurt])), state.plans, state.storm.phase, state.harbour.phase, loadedNow(state), state.barrage.salvos.length, state.burn.flight !== null,
    state.belt.journeys.filter(({ side }) => side === 'us').map(({ id }) => id), state.fleet.ships.map(({ id, at }) => [id, at]), state.orders.open.map(({ id, sent }) => [id, sent]),
  ]);
}

/** Whoever holds the phone while a contract is played: answers all calls by way of the app's own session, and writes everything down. */
class Player {
  session: Session;
  readonly said: Said[] = [];
  readonly quiet: Quiet[] = [];
  readonly by: number[] = [];
  most = 0;
  readonly #start: Profile;
  readonly #road: Road;
  readonly #state: GameState;
  readonly #opened = new Set<string>();
  #doings = '';
  #since: { tick: number; credits: number };
  #read = false;

  constructor(profile: Profile, state: GameState, road: Road) {
    this.#start = profile;
    this.#road = road;
    this.#state = state;
    this.#since = { tick: state.tick, credits: state.credits };
    this.session = new Session(state, profile.heard, false, profile);
  }
  get profile(): Profile { return { ...this.#start, heard: this.session.heard }; }

  say(id: string, who: TaleSpeaker | 'screen', lines: readonly string[], reply?: string): void {
    const { contract } = this.#state, name = who === 'screen' ? 'SCREEN' : speakerOf(who, this.#state).name;
    this.said.push({ contract, day: dayOf(this.#state), id, who: name, lines, reply });
  }
  talk(id: string, { who, lines, plain, look }: Pick<TaleTalk, 'who' | 'lines' | 'plain' | 'look'>, reply?: string): void { this.say(id, who, [...(look === undefined ? [] : [`<${look}>`]), ...lines, ...(plain === undefined ? [] : [`(${plain})`])], reply); }

  /** Every time that the player looks: what rings, what waits under Comms, and what stands open at the court and at the harbour. */
  look = (): void => {
    const { session } = this, state = this.#state;
    // It rings when the clock goes on, however little.
    session.advance(1e-9);
    this.#answerAll();
    if (contractOf(state).views.includes('comms')) for (const who of RIVALS) this.#comms(who);
    if (state.storm.phase === 'open' && !this.#read) this.#hall();
    this.#watch();
  };
  #watch(): void {
    const state = this.#state, now = doings(state), at = { tick: state.tick, credits: Math.round(state.credits) };
    this.most = Math.max(this.most, at.credits);
    if (state.tick >= this.by.length * 10 * DAY) this.by.push(at.credits);
    if (now === this.#doings) return;
    this.#doings = now;
    this.#stir(at);
  }
  #stir(at: { tick: number; credits: number }): void {
    const { tick, credits } = this.#since, day = (n: number): number => Math.floor(n / DAY) + 1;
    if (at.tick - tick > LONG) this.quiet.push({ from: day(tick), to: day(at.tick), credits: [credits, at.credits], free: CELLS - this.#state.rocks[0].buildings.length });
    this.#since = at;
  }
  /** The end of the contract also ends whatever quiet there was. */
  close(): void { this.#stir({ tick: this.#state.tick, credits: Math.round(this.#state.credits) }); }

  #answerAll(): void {
    for (let n = 0; this.session.call !== null; n += 1) {
      if (n > 80) throw new Error(`Never off the phone: ${this.session.call.id}`);
      const { call } = this.session;
      if (this.#road.late === true && call.id.endsWith('3-sos') && call.insists !== true) { this.say(call.id, call.who, call.lines, 'Ignore'); this.session.ignore(); this.session.advance(1e-9); } else this.#answer(call);
    }
    if (this.session.weighing === 'sure') this.#sure();
    if (mustFetch(this.profile)) this.#fetch();
  }
  #replyTo(call: Call): Reply {
    const { replies } = call, can = replies.filter((reply) => this.session.canGive(reply)), bring = replies.some(({ then, cost, opens }) => then.length > 0 || cost !== undefined || opens !== undefined);
    const wanted = call.id === '5-choose' ? (this.#road.vex === 'asked' ? can.find(({ then }) => then.length > 0) ?? can.at(-1) : can.find(({ opens }) => opens !== undefined)) : bring ? can[0] : can[this.#start.seed % can.length];
    if (wanted === undefined) throw new Error(`There is no answer to ${call.id}`);
    return wanted;
  }
  #answer(call: Call): void {
    const { id, who, look, plain, odo, news, scene } = call, reply = this.#replyTo(call), others = call.replies.filter((each) => each !== reply).map(({ text }) => text);
    this.say(id, who, [
      ...(look === undefined ? [] : [`<${look}>`]), ...(news === undefined ? [] : [`[NEWS: ${news.headline}. ${news.under}]`]), ...(scene === undefined ? [] : [`[FOUND: ${scene.title}. ${scene.where}]`]),
      ...call.lines, ...(plain === undefined ? [] : [`(${plain})`]), ...(odo === undefined ? [] : [`ODO: ${odo}`]),
    ], `${reply.text}${reply.likely === undefined ? '' : ` {${reply.likely}}`}${others.length > 0 ? `  / not said: ${others.join(' | ')}` : ''}`);
    this.session.answer(reply);
    this.#stir({ tick: this.#state.tick, credits: Math.round(this.#state.credits) });
  }
  /** What waits under Comms. A demand is met if it is one of the few that are worth it, and else let go on its last day. */
  #comms(who: (typeof RIVALS)[number]): void {
    const { session } = this, state = this.#state, waiting = waitingCall(state, who, session.heard);
    if (waiting === null) return;
    const { made, due } = state.relations.demands, [yes, no] = waiting.replies, demand = waiting.until !== undefined && no !== undefined;
    if (!this.#opened.has(waiting.id)) this.say(waiting.id, waiting.who, [`<comms> ${waiting.lines.join(' ')}`, ...(waiting.odo === undefined ? [] : [`ODO: ${waiting.odo}`])]);
    this.#opened.add(waiting.id);
    const reply = !demand ? yes : yes !== undefined && (MIX as readonly number[]).includes(made) && session.canGive(yes) ? yes : due !== null && due - state.tick < DAY ? no : undefined;
    if (reply === undefined) return;
    session.take(waiting);
    // Their hello comes first, when we have never spoken.
    while (session.call !== null && session.call.id !== waiting.id) this.#answer(session.call);
    session.answer(reply);
    this.say(`${waiting.id}-answer`, 'screen', [`We say: ${reply.text}`]);
    this.#answerAll();
  }
  /** The sheet between the two taps. */
  #sure(): void {
    const { STORM: { sure } } = taleWords();
    this.session.weigh(null);
    if (cannot(this.#state, 'stormed') !== null) return;
    this.say('storm-sure', 'screen', [sure.title, ...sure.lines, sure.kind], sure.yes);
    this.session.send({ type: 'stormCourt' });
    this.session.advance(1e-9);
    this.#answerAll();
  }
  /** Flies out to Odo. The app saves, and opens the contract anew when we are back. */
  #fetch(): void {
    for (const [id, line] of Object.entries(taleWords().RESCUE_LINES)) if (!/seen|out|kinder/.test(id)) this.say(id, 'odo', [`<rescue flight> ${line}`]);
    const profile = fetched(this.profile, true);
    sameAfterSave({ ...profile, run: this.#state });
    this.session = new Session(this.#state, profile.heard, false, profile);
    this.#answerAll();
  }
  #steps(steps: readonly Step[]): void {
    const { isFor, RECORDINGS } = taleWords(), { tale } = this.#state, left = [...steps];
    for (let step = left.shift(); step !== undefined; step = left.shift()) {
      if (tale !== null && !isFor(step.only, { path: [this.#state.contract], guest: true, vex: tale.vex ?? this.#state.storm.how, elder: tale.elder, kept: tale.kept.length, heard: lastingNames(this.session.heard) })) continue;
      if ('recording' in step) { this.say(`recording-${String(step.recording)}`, 'screen', recorded(RECORDINGS[step.recording])); continue; }
      if ('page' in step) { this.say('page', 'screen', [step.page.title, ...step.page.lines]); continue; }
      const { replies = [] } = step, reply = replies[this.#start.seed % Math.max(1, replies.length)];
      this.talk(step.voiced?.[0] ?? 'said', step, reply?.text);
      left.unshift(...reply?.after ?? []);
    }
  }
  #hall(): void {
    const { tale, storm, contract } = this.#state;
    this.#read = true;
    if (tale !== null) this.#steps(sceneFor(taleWords().COURT, storm.how, tale, [contract], this.session.heard));
  }

  /** What is said while the two rocks are brought together. */
  join(): void {
    const { JOINING, BOATS } = taleWords(), way = JOINING[this.#road.elder];
    this.say('joining', 'screen', [...way.way, ...(this.#road.elder === 'asked' ? BOATS.map(([before]) => before) : []), way.touch, way.bridge, way.rest]);
  }
  /** At the gate: everything up to the last yes. */
  gate(end: End): void {
    const { AT_THE_GATE, IF_KEPT, ALWAYS_PLAYED, WHAT_THEY_THINK, THE_CHOICE, TALE_ENDINGS } = taleWords(), state = this.#state;
    this.#steps([AT_THE_GATE]);
    apply(state, { type: 'playEvidence' });
    for (const n of [1, 2, 3, 4] as const) if (state.tale?.kept.includes(n) === true) this.say(`evidence-${String(n)}`, 'screen', [IF_KEPT[n]]);
    for (const n of [5, 6] as const) this.say(`evidence-${String(n)}`, 'screen', [ALWAYS_PLAYED[n]]);
    this.#steps([...WHAT_THEY_THINK, THE_CHOICE[shutBecause(state, 'choice') === null ? 'both' : 'force']]);
    this.say('ways', 'screen', Object.values(TALE_ENDINGS).map(({ name, means, id }) => `${name}: ${means}${shutBecause(state, id) === null ? '' : ` Shut. ${String(shutBecause(state, id))}.`}`), TALE_ENDINGS[end].name);
    this.#steps([...TALE_ENDINGS[end].before, ...TALE_ENDINGS[end].during]);
    apply(state, { type: 'chooseEnd', end });
  }
  after(end: End): void {
    const { after, lastCall, last } = taleWords().TALE_ENDINGS[end];
    this.#steps([...after, lastCall]);
    this.say('last', 'screen', [last]);
  }
}
const recorded = ({ title, from, heard, after }: Recording): string[] => [`${title}, ${from}`, ...taleWords().written({ heard }), `(${after})`];

/** Through a save and back, which may change nothing. */
function sameAfterSave(profile: Profile): Profile {
  const text = JSON.stringify(profile), back = parseProfile(text);
  if (back === null || JSON.stringify(back) !== text) throw new Error(`A save in contract ${profile.contract} did not come back as it was`);
  return back;
}

/** Credits from which on somebody would sooner have another turret than the money, and turrets that are enough for anybody. Whoever buys them before there are a few mines soon has no money left. */
const PLENTY = 900, ENOUGH = 9, WORKS = 3, minesOf = ({ buildings }: Colony): number => buildings.filter(({ kind }) => kind === 'mine').length;
/** Plays the contract to its end, with a player who knows what they are doing: one who buys the plans for the twin turret once, and does not sit on money while the raids grow. */
function playOut(player: Player, state: GameState, road: Road, seed: number): void {
  const twins = planner();
  const look = (): void => {
    player.look();
    // What somebody has ordered goes to them before the hauler gets any of it.
    if (['5a', '5b', '6', '7'].includes(state.contract)) for (const { id } of [...state.orders.open]) apply(state, { type: 'deliver', rock: 0, order: id, crates: 20 });
    // Nobody raids much in the third, and in the fifth every credit goes into the ships or the missiles.
    if (!['2', '4', '6', '7'].includes(state.contract)) return;
    twins(state);
    const [anvil] = state.rocks;
    if (state.credits < PLENTY || gunsOf(anvil) >= ENOUGH || minesOf(anvil) < WORKS || underAttack(anvil) || !hasPlans(state, 'turret') || anvil.buildings.some((b) => !finished(b))) return;
    const kind = neededFirst(state, anvil, 'turret') ?? 'turret';
    const [cell] = Array.from({ length: CELLS }, (_, n) => n).filter((n) => !ENGINE_CELLS.includes(n) && canBuild(state, anvil, kind, n)).sort((a, b) => worth(anvil, kind, b) - worth(anvil, kind, a));
    if (cell !== undefined) apply(state, { type: 'build', rock: 0, kind, cell });
  };
  switch (state.contract) {
    case '1': case '2': play(state, longer(state.contract === '1' ? BALANCED : GUARDED), 0.5, true, NEVER, { manage(now) { look(); sellAll(now); }, adapts: true }); return;
    case '3a': settler(state, { ...SENSIBLE, list: longer(SENSIBLE.list), watch: look }, NEVER); return;
    case '3b': play(state, longer(BALANCED), 0.5, true, NEVER, { ...FILLER, manage(now) { look(); FILLER.manage(now); moveOn(now); } }); return;
    case '4': { const talks = talker(MIX, true); play(state, longer(GOOD_TURRETS), 0.5, true, NEVER, { ...talks, manage(now) { look(); talks.manage(now); tendSecond(now); } }); return; }
    case '5a': case '5b': {
      const fights = warrior(state, true), storm = storming(state.contract === '5a' ? commodore : surveyor(), { from: null, sent: 0, fought: 0, refused: 0 });
      // The ships and the missiles come out of the same purse, so nothing more is built than the list has.
      play(state, state.contract === '5a' ? COLONY : SILOS, 0.5, true, NEVER, {
        adapts: true,
        manage(now) {
          look();
          if (now.storm.phase === 'shut') { fights.manage(now); return; }
          sellAll(now);
          if (road.vex === 'stormed') storm(now); else apply(now, { type: now.storm.phase === 'open' ? 'readRecord' : 'askCourt' });
        },
      });
      return;
    }
    case '6': {
      let joins = false;
      befriend(state, road.elder, 'steady', (now) => { if (now.joining.run !== null && !joins) { joins = true; player.join(); } look(); });
      return;
    }
    case '7': {
      let ended = false;
      arrive(state, 'steady', seed, (now) => {
        const { harbour } = now;
        look();
        if (harbour.phase === 'gate') { if (harbour.tries === 0) player.gate(road.end); else { apply(now, { type: 'chooseEnd', end: road.end }); player.say('again', 'screen', ['At the gate again.']); } }
        if (harbour.line !== null && !harbour.settled) hold(now, GOOD);
        if (harbour.settled && !ended) { ended = true; player.after(road.end); }
      });
    }
  }
}

/** The screens between two contracts, in the order in which the big button leads to them. */
function between(profile: Profile, road: Road, said: Said[]): Profile {
  const { RECORDINGS, FURNACE, PARTING, TALE_FORKS } = taleWords(), { contract } = profile;
  let now = profile;
  const say = (id: string, who: string, lines: readonly string[], reply?: string): void => { said.push({ contract, day: null, id, who, lines, reply }); };
  const n = undecided(now);
  if (n !== null) {
    say(`recording-${String(n)}`, 'SCREEN', ['Your miners found this', ...recorded(RECORDINGS[n])]);
    say(`furnace-${String(n)}`, 'Marlow', FURNACE[n], road.recordings === 'kept' ? 'Keep it' : `Burn it for ${String(FURNACE_PAYS)} credits`);
    now = decide(now, road.recordings);
  }
  if (isParting(now)) {
    const { GOODBYE, SEEN, NEWS } = PARTING;
    say('parting', 'Uncle Odo', Object.values(GOODBYE.words), GOODBYE.reply);
    say('parting-seen', 'SCREEN', [...Object.values(SEEN.before), '[His ship is shot at, and is gone]', ...Object.values(SEEN.after)]);
    while (isParting(now)) {
      const news = NEWS[newsHeard(now)];
      if (news !== undefined) say(`news-${String(newsHeard(now) + 1)}`, speakerOf(news.who, now).name, Object.values(news.words), news.reply);
      now = hearNews(now, NEWS.length);
    }
  }
  const [blueprint] = blueprintsFor(now);
  if (blueprint !== undefined) { say('blueprint', 'SCREEN', [`Blueprints: ${blueprintsFor(now).join(', ')}`], blueprint); now = pick(now, blueprint, 'grund'); }
  if (choicesOf(now).length > 0) {
    const to = choicesOf(now).includes(road.third) ? road.third : road.fifth, fork = Object.values(TALE_FORKS).find(({ paths }) => paths.some((path) => path.to === to));
    if (fork !== undefined) say('fork', 'Marlow', [...fork.talk.lines, ...fork.paths.map(({ line }) => `- ${line}`)], contractsOf(now.tale)[to].name);
    now = choose(now, to);
  }
  if (now.flown) return now;
  // Every line of the way there, without the praise for the beacons.
  const voyage = new Voyage(now), heard = [voyage.said];
  for (let age = 0; age < 40; age += 0.5) { voyage.hear({ age, lit: 0, passed: false, missed: false, met: false, done: false }, 5); if (heard.at(-1) !== voyage.said) heard.push(voyage.said); }
  said.push({ contract: now.contract, day: null, id: 'flight', who: 'SCREEN', lines: [`${voyage.place}. ${heard.join(' ')}`] });
  return { ...now, flown: true };
}

/** The charter before anything is played. `which` of the three captains takes it. */
export function begin(seed: number, which = 0): Charter {
  const captain = captainsFor(seed)[which];
  if (captain === undefined) throw new Error('There are only three captains');
  return { profile: newCharter({ ...newProfile(seed), tale: NEW_TALE }, seed, captain), said: [], legs: [] };
}
/** Plays the next contract until it is won. Whoever runs out of licences is given more, and it is written down. */
export function goOn({ profile: from, said: before, legs: played }: Charter, road: Road): Charter {
  const said = [...before], legs = [...played];
  let profile = from;
  for (let tries = 0; tries < 6; tries += 1) {
    profile = sameAfterSave(between(profile, road, said));
    const state = deal(profile), player = new Player(profile, state, road), start = Math.round(state.credits), sky = conditionOf(profile);
    if (sky !== null) player.say('sky', 'screen', [sky]);
    playOut(player, state, road, profile.seed);
    player.close();
    const how = state.result === 'won' ? 'won' : state.rocks[0].buildings.some((b) => b.kind === 'command' && finished(b)) ? 'late' : 'command';
    player.talk(`${state.contract}-${how}`, lastWord(state, how, player.session.heard));
    legs.push({
      contract: state.contract, result: state.result, day: dayOf(state), minutes: state.tick / TICKS_PER_SECOND / 60, words: player.said.reduce((sum, each) => sum + wordsIn(each), 0),
      credits: { start, end: Math.round(state.credits), most: player.most, by: player.by }, quiet: player.quiet,
    });
    said.push(...player.said);
    profile = sameAfterSave(settle(player.profile, state));
    if (state.result === 'won') return { profile, said, legs };
    if (profile.licences <= 0) { said.push({ contract: state.contract, day: null, id: 'over', who: 'SCREEN', lines: ['The charter is over here. The script goes on with new licences.'] }); profile = { ...profile, licences: LICENCES }; }
  }
  throw new Error(`Contract ${profile.contract} was not won in six tries, seed ${String(profile.seed)}: ${legs.slice(-6).map(({ day, result }) => `${String(result)} on day ${String(day)}`).join(', ')}`);
}
/** From the first call to the last word. */
export function whole(seed: number, which: number, road: Road): Charter {
  let charter = begin(seed, which);
  while (!charter.profile.path.includes('7')) charter = goOn(charter, road);
  return charter;
}

/** How a charter reads. */
export function written({ said, legs }: Charter): string {
  const lines = said.map(({ contract, day, id, who, lines: all, reply }) => `[${contract}${day === null ? ' --' : ` d${String(day)}`}] ${id} · ${who}\n${all.map((line) => `    ${line}`).join('\n')}${reply === undefined ? '' : `\n    > ${reply}`}`);
  return `${legs.map(summed).join('\n')}\n\n${lines.join('\n')}\n`;
}
export const summed = ({ contract, result, day, minutes, words, credits, quiet }: Leg): string => `${contract} ${String(result)} day ${String(day)}, ${minutes.toFixed(1)} min + ${String(words)} words; credits ${String(credits.start)} to ${String(credits.end)}, most ${String(credits.most)}, every 10 days ${credits.by.join(' ')}; quiet ${quiet.map((q) => `d${String(q.from)}-${String(q.to)} (${q.credits.join('>')} cr, ${String(q.free)} free)`).join(', ') || 'never'}`;
