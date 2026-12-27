/** One contract being played: the clock, what the player is holding, and what has just happened. */
import { affords } from '@game/colony';
import { TICKS_PER_SECOND, type Kind } from '@game/content';
import { outOfReach } from '@game/goal';
import { isOnLine } from '@game/line';
import { colonyAt, type Colony, type GameState } from '@game/state';
import { apply, step } from '@game/step';
import type { Command, GameEvent } from '@game/systems';
import type { Looks } from '@render/Stage';
import { TRUCE_SIGNED } from '@progress/profile';
import { greeted, NO_CHARTER, nextCall, useless, type Call, type Charter, type Reply } from './story';
import { TELLS } from './tells';
import type { ViewId } from './views/view';

export type Speed = 0 | 1 | 2;
type Listener = (events: readonly GameEvent[]) => void;

const NOTE_SECONDS = 3.2;
/** After a call was ignored, until the same one may ring again. */
const QUIET_SECONDS = 15;
const REDRAW_SECONDS = 0.12;
/** Kept with the calls that were heard. */
const READ = '7-read';
/** The same, with how many steps of the last scene have been heard behind it, and how many pages of the next one. */
const TOLD = '7-told-';
/** Kept with the calls that were heard, and forgotten with them once the contract is over or begun again. */
const PLAYS_ON = 'plays-on';

export class Session {
  readonly state: GameState;
  heard: readonly string[];
  speed: Speed = 1;
  view: ViewId = 'rock';
  /** The rock on the screen. Anvil is 0. */
  rock = 0;
  /** What the player is holding over each scene. */
  readonly looks: Looks = { board: { kind: null, cell: null }, map: { rock: null, from: null, pull: null, spot: null }, barrage: { from: null, to: null, kept: [] }, burn: null, joining: null, dock: null, line: null };
  call: Call | null = null;
  /** Whether calls come on the pane of glass, as in the new story. */
  glass: boolean;
  /** Whether a finger is on the screen. Nobody comes on the glass while it is, or they would cut into whatever it is doing. */
  touched = false;
  note = '';
  version = 0;
  menu = false;
  /** Why the contract cannot be won any more, until the player has decided what to do about it. */
  hopeless: string | null = null;
  /** Whether we have gone back up from the courthouse, to build before we choose. */
  #away = false;
  /** Kinds that can be built from now on, until the player has seen them light up in the strip. */
  fresh: readonly Kind[] = [];
  /** What is being decided about the court of the new story: which way, or whether to storm it after all. */
  weighing: 'ways' | 'sure' | null = null;
  /** We are on the way into the court, and the clock waits outside. */
  entering = false;
  /** The sheet behind the Credits box. */
  money = false;
  readonly #charter: Charter;
  #noteFor = 0;
  /** The calls that were ignored, and for how many more seconds each of them keeps quiet. */
  readonly #ignored = new Map<string, number>();
  /** The call that was answered, and with what, while they still speak about it. Nothing is paid or heard before the last page, so whoever comes back in the middle finds it as it was. */
  #answered: { readonly call: Call; readonly reply: Reply } | null = null;
  #owed = 0;
  #sinceDraw = 0;
  readonly #watchers = new Set<() => void>();
  readonly #listeners = new Set<Listener>();

  constructor(state: GameState, heard: readonly string[], paused: boolean, charter: Charter = NO_CHARTER) {
    this.state = state;
    this.glass = state.tale !== null || state.quick.scenario !== null;
    this.#charter = charter;
    this.heard = heard;
    if (paused) this.speed = 0;
    if (state.burn.run !== null) this.view = 'burn';
    if (state.joining.run !== null) this.view = 'joining';
    if (state.harbour.push !== undefined || state.harbour.phase === 'gate' || this.#allSaid === false) this.view = 'dock';
    if (isOnLine(state)) this.view = 'line';
    this.#look();
    this.#ring();
  }

  readonly watch = (watcher: () => void): (() => void) => { this.#watchers.add(watcher); return () => { this.#watchers.delete(watcher); }; };
  listen(listener: Listener): () => void { this.#listeners.add(listener); return () => { this.#listeners.delete(listener); }; }
  changed(): void { this.version += 1; for (const watcher of this.#watchers) watcher(); }
  get colony(): Colony { return colonyAt(this.state, this.rock) ?? this.state.rocks[0]; }
  /** The rock of ours that the panels are about, also while the player looks at somebody else's. */
  get home(): Colony { return this.colony.owner === 'us' ? this.colony : this.state.rocks[0]; }
  /** Something lies over the game, so whatever was being held is let go of. */
  get covered(): boolean { return this.call !== null || this.menu || this.money || this.weighing !== null || this.entering || this.choosing || this.deciding || this.hopeless !== null; }
  say(note: string): void { this.note = note; this.#noteFor = NOTE_SECONDS; }
  hush(): void { this.note = ''; this.#noteFor = 0; }

  /** How far it is to the next tick, for drawing things between where they were and will be. */
  get part(): number { return this.stopped ? 0 : this.#owed; }
  /** Two gifts wait to be chosen between. */
  get choosing(): boolean { return this.state.quick.gifts.length > 0; }
  /** We stand in front of the record, and nothing goes on until something is done with it. */
  get deciding(): boolean { return this.state.court.phase === 'door' && this.state.result === null && this.call === null && !this.#away; }
  leaveDoor(): void { this.#away = true; this.changed(); }
  toDoor(): void { this.#away = false; this.changed(); }
  get hasRead(): boolean { return this.heard.includes(READ); }
  read(): void { this.heard = [...this.heard, READ]; this.changed(); }
  /** How many steps of the last scene have been heard. Whoever opens the game again in the middle of it goes on from there. */
  get told(): { readonly steps: number; readonly pages: number } { const [steps = 0, pages = 0] = this.heard.find((id) => id.startsWith(TOLD))?.slice(TOLD.length).split('-').map(Number) ?? []; return { steps, pages }; }
  toldOn(steps: number, pages = 0): void { this.heard = [...this.heard.filter((id) => !id.startsWith(TOLD)), `${TOLD}${String(steps)}-${String(pages)}`]; this.changed(); }
  /** Whether everything has been said after the last act, or null before it is over. */
  get #allSaid(): boolean | null { const { settled, phase } = this.state.harbour; return settled ? phase === 'over' : null; }
  /** While we stand at the harbour gate nothing goes on, nor does it once all is over. Whoever goes back up from the gate to build lets it. */
  get atGate(): boolean { return this.#allSaid === false || (this.state.harbour.phase === 'gate' && this.view === 'dock'); }
  get stopped(): boolean { return this.speed === 0 || this.atGate || this.covered || this.state.result !== null; }

  /** The rock is being flown by hand, so Fast has to wait until that is over, and so has everybody who would ring. */
  get #byHand(): boolean { return this.state.burn.run !== null || this.state.joining.run !== null || this.state.harbour.push !== undefined || isOnLine(this.state); }
  get #pace(): number { return !this.#byHand ? this.speed : Math.min(1, this.speed); }

  send(command: Command): boolean {
    if (command.type === 'join' && command.how === 'asked' && this.#hearFirst()) return false;
    const events = apply(this.state, command);
    this.#tell(events);
    this.changed();
    return events.length > 0;
  }

  /** In the new story, whatever is still to be said before the Elder can be asked is said now, also while the game stands still. */
  #hearFirst(): boolean {
    if (!this.glass || this.call !== null) return false;
    this.call = nextCall(this.state, this.heard, this.#charter, [...this.#ignored.keys()]);
    if (this.call !== null) this.changed();
    return this.call !== null;
  }

  /** Moves on by real seconds. */
  advance(seconds: number): void {
    if (!this.stopped) this.#play(seconds);
    // A note waits behind whatever lies over the game, or nobody would have read it.
    if (this.#noteFor > 0 && !this.covered) { this.#noteFor -= seconds; if (this.#noteFor <= 0) { this.note = ''; this.changed(); } }
    this.#sinceDraw += seconds;
    if (this.#sinceDraw > REDRAW_SECONDS && !this.stopped) { this.#sinceDraw = 0; this.changed(); }
  }
  #play(seconds: number): void {
    for (const [id, left] of this.#ignored) if (left > seconds) this.#ignored.set(id, left - seconds); else this.#ignored.delete(id);
    this.#owed += Math.min(seconds, 0.1) * TICKS_PER_SECOND * this.#pace;
    const events: GameEvent[] = [];
    while (this.#owed >= 1) { this.#owed -= 1; events.push(...step(this.state)); }
    if (events.length > 0) this.#tell(events);
    if (events.some(({ type }) => type === 'day')) this.#look();
    // What was held over a rock that has gone must not end up on Anvil.
    if (colonyAt(this.state, this.rock) === undefined) { this.rock = 0; this.#putDown(); }
    this.#ring();
    // Nothing is drawn again while the game stands still, so whatever has stopped it has to be shown now.
    if (this.stopped) this.changed();
  }

  #ring(): void {
    // Nobody rings while the player steers.
    if ((this.glass && this.touched) || this.call !== null || this.state.result !== null || this.#byHand) return;
    this.call = nextCall(this.state, this.heard, this.#charter, [...this.#ignored.keys()]);
    if (this.call !== null) this.changed();
  }
  #look(): void { if (!this.heard.includes(PLAYS_ON) && this.state.result === null && !this.#byHand) this.hopeless = outOfReach(this.state); }
  playOn(): void { this.heard = [...this.heard, PLAYS_ON]; this.hopeless = null; this.changed(); }
  /** Opens a call that waits under Comms. */
  take(call: Call): void { this.call = greeted(this.state, this.heard, call); this.changed(); }
  /** Closes it unanswered. It goes on waiting. */
  putOff(): void { if (this.call?.waits !== true) return; this.call = null; this.#ring(); this.changed(); }
  /** Hangs up on a call that rings. It is never lost: nobody has heard it yet, so it rings again. */
  ignore(): void { if (this.call?.rings !== true) return; this.#ignored.set(this.call.id, QUIET_SECONDS); this.call = null; this.changed(); }
  /** Whether it can be paid for, and brings what it says. */
  canGive(reply: Reply): boolean {
    return useless(this.state, reply) === null && (reply.cost ?? []).every((effect) => affords(this.state, colonyAt(this.state, this.call?.rock ?? 0) ?? this.state.rocks[0], effect));
  }
  answer(reply = this.call?.replies[0]): void {
    if (this.call === null || reply === undefined || !this.canGive(reply)) return;
    const { call, reply: given } = this.#answered ?? { call: this.call, reply }, { id, rock = 0, waits = false } = call, next = reply.after ?? null;
    this.#answered = next?.page === true ? { call, reply: given } : null;
    this.call = next;
    if (this.#answered !== null) { this.changed(); return; }
    // One that waits leaves the state when it is answered, and may come again.
    if (!waits) this.heard = [...this.heard, id, ...(given.leaves === undefined ? [] : [given.leaves])];
    for (const effect of given.cost ?? []) this.send({ type: 'effect', rock, effect });
    for (const command of given.then) this.send(command);
    if (given.opens !== undefined) this.weighing = given.opens;
    this.#ring();
    this.changed();
  }

  #tell(events: readonly GameEvent[]): void {
    // Contract 5 asks whether there was one before it.
    if (this.state.tale !== null && Number.parseInt(this.state.contract) < 5 && !this.heard.includes(TRUCE_SIGNED) && events.some((event) => event.type === 'truceSigned' && event.who === 'kryll')) this.heard = [...this.heard, TRUCE_SIGNED];
    if (events.some(({ type }) => type === 'atTheDoor')) this.#away = false;
    if (events.some(({ type }) => type === 'ramBegan')) { this.open('burn'); this.rock = 0; }
    if (events.some(({ type }) => type === 'ramOver')) this.visit(0);
    if (events.some(({ type }) => type === 'joinBegan')) { this.open('joining'); this.rock = 0; }
    if (events.some(({ type }) => type === 'atTheGate' || type === 'backAtTheGate')) { this.open('dock'); this.rock = 0; }
    if (events.some((event) => event.type === 'endChosen' && event.end === 'force')) { this.open('dock'); this.rock = 0; }
    if (events.some((event) => event.type === 'endChosen' && event.end === 'choice')) { this.open('line'); this.rock = 0; }
    // Both of them at first, as they were a moment ago.
    if (events.some(({ type }) => type === 'joined')) { this.visit(0); this.looks.board = { kind: null, cell: null, all: true }; }
    if (events.some(({ type }) => type === 'harbourSettled')) { this.open('dock'); this.rock = 0; }
    for (const event of events) if (event.type === 'plansLanded') this.fresh = event.kinds; else if (event.type === 'plansCopied') this.fresh = [event.kind];
    for (const event of events) for (const { notes } of TELLS) {
      const note = (notes?.[event.type] as ((event: GameEvent, state: GameState) => string | null) | undefined)?.(event, this.state);
      if (typeof note === 'string') this.say(note);
    }
    for (const listener of this.#listeners) listener(events);
  }

  setSpeed(speed: Speed): void { this.speed = speed; this.changed(); }
  open(view: ViewId): void {
    this.view = view;
    // The hauler only calls at Anvil, and only Anvil's store is for gifts and orders.
    if (view === 'trade' || view === 'comms') this.rock = 0;
    this.#putDown();
  }
  /** Opens the map, where the next line between two rocks of ours is for the fleet. */
  openForFleet(): void { this.open('scan'); this.looks.map = { ...this.looks.map, fleet: true }; }
  /** Goes to look at a rock that somebody lives on. */
  visit(rock: number): void { this.rock = rock; this.view = 'rock'; this.#putDown(); }
  /** Puts another rock on the screen, under the panel that is up. */
  turnTo(rock: number): void { if (this.rock !== rock) { this.rock = rock; this.changed(); } }
  #putDown(): void { this.looks.board = { kind: null, cell: null }; this.looks.map = { rock: null, from: null, pull: null, spot: null }; this.changed(); }
  setMenu(open: boolean): void { this.menu = open; this.changed(); }
  weigh(what: Session['weighing']): void { this.weighing = what; this.changed(); }
  /** False when the door could not be opened after all, so that it can be tried again. */
  enter(entering = true): void { this.entering = entering; this.changed(); }
  setMoney(open: boolean): void { this.money = open; this.changed(); }
}
