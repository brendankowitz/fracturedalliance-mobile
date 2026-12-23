/** One contract being played: the clock, what the player is holding, and what has just happened. */
import { affords } from '@game/colony';
import { BUILDINGS, TICKS_PER_SECOND } from '@game/content';
import { at, colonyAt, type Colony, type GameState } from '@game/state';
import { apply, step } from '@game/step';
import type { Command, GameEvent } from '@game/systems';
import type { Looks } from '@render/Stage';
import { nextCall, type Call, type Reply } from './story';
import type { ViewId } from './views/view';

export type Speed = 0 | 1 | 2;
type Listener = (events: readonly GameEvent[]) => void;

const NOTE_SECONDS = 3.2;
const REDRAW_SECONDS = 0.12;

export class Session {
  readonly state: GameState;
  heard: readonly string[];
  speed: Speed = 1;
  view: ViewId = 'rock';
  /** The rock on the screen. Anvil is 0. */
  rock = 0;
  /** What the player is holding over each scene. */
  readonly looks: Looks = { board: { kind: null, cell: null }, map: null, barrage: null, burn: null };
  call: Call | null = null;
  note = '';
  version = 0;
  menu = false;
  #noteFor = 0;
  #owed = 0;
  #sinceDraw = 0;
  readonly #watchers = new Set<() => void>();
  readonly #listeners = new Set<Listener>();

  constructor(state: GameState, heard: readonly string[], paused: boolean) {
    this.state = state;
    this.heard = heard;
    if (paused) this.speed = 0;
    this.#ring();
  }

  readonly watch = (watcher: () => void): (() => void) => { this.#watchers.add(watcher); return () => { this.#watchers.delete(watcher); }; };
  listen(listener: Listener): () => void { this.#listeners.add(listener); return () => { this.#listeners.delete(listener); }; }
  changed(): void { this.version += 1; for (const watcher of this.#watchers) watcher(); }
  get colony(): Colony { return colonyAt(this.state, this.rock) ?? this.state.rocks[0]; }
  say(note: string): void { this.note = note; this.#noteFor = NOTE_SECONDS; }
  hush(): void { this.note = ''; this.#noteFor = 0; }

  /** How far it is to the next tick, for drawing things between where they were and will be. */
  get part(): number { return this.stopped ? 0 : this.#owed; }
  get stopped(): boolean { return this.speed === 0 || this.call !== null || this.menu || this.state.result !== null; }

  send(command: Command): boolean {
    const events = apply(this.state, command);
    this.#tell(events);
    this.changed();
    return events.length > 0;
  }

  /** Moves on by real seconds. */
  advance(seconds: number): void {
    if (!this.stopped) {
      this.#owed += Math.min(seconds, 0.1) * TICKS_PER_SECOND * this.speed;
      const events: GameEvent[] = [];
      while (this.#owed >= 1) { this.#owed -= 1; events.push(...step(this.state)); }
      if (events.length > 0) this.#tell(events);
      this.#ring();
    }
    if (this.#noteFor > 0) { this.#noteFor -= seconds; if (this.#noteFor <= 0) { this.note = ''; this.changed(); } }
    this.#sinceDraw += seconds;
    if (this.#sinceDraw > REDRAW_SECONDS && !this.stopped) { this.#sinceDraw = 0; this.changed(); }
  }

  #ring(): void {
    if (this.call !== null || this.state.result !== null) return;
    this.call = nextCall(this.state, this.heard);
    if (this.call !== null) this.changed();
  }
  canGive(reply: Reply): boolean { return (reply.cost ?? []).every((effect) => affords(this.state, this.state.rocks[0], effect)); }
  answer(reply = this.call?.replies[0]): void {
    if (this.call === null || reply === undefined || !this.canGive(reply)) return;
    this.heard = [...this.heard, this.call.id];
    this.call = null;
    for (const effect of reply.cost ?? []) this.send({ type: 'effect', rock: 0, effect });
    for (const command of reply.then) this.send(command);
    this.#ring();
    this.changed();
  }

  #tell(events: readonly GameEvent[]): void {
    for (const event of events) {
      if (event.type === 'arrived') this.say(`${event.people} new ${event.people === 1 ? 'person has' : 'people have'} moved in.`);
      if (event.type === 'left') this.say(`${event.people} ${event.people === 1 ? 'person has' : 'people have'} left the colony.`);
      if (event.type === 'destroyed') this.say('A building has been destroyed.');
      if (event.type === 'raidOver') this.say('The sky is clear.');
      if (event.type === 'built') { const colony = colonyAt(this.state, event.rock), b = colony === undefined ? undefined : at(colony, event.cell); if (b !== undefined) this.say(`${BUILDINGS[b.kind].name} is running.`); }
      if (event.type === 'loan') this.say('300 credits from Marlow. The next 15 crates are Helion’s.');
    }
    for (const listener of this.#listeners) listener(events);
  }

  setSpeed(speed: Speed): void { this.speed = speed; this.changed(); }
  open(view: ViewId): void { this.view = view; this.looks.board = { kind: null, cell: null }; this.changed(); }
  setMenu(open: boolean): void { this.menu = open; this.changed(); }
}
