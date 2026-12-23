/** One contract being played: the clock, what the player is holding, and what has just happened. */
import { BUILDINGS, DAY, ORE, TICKS_PER_SECOND, type Kind } from '@game/content';
import { canBuild, fits, lacking } from '@game/colony';
import { apply, step, type Command } from '@game/step';
import { at, type GameEvent, type GameState } from '@game/state';
import type { Look } from '@render/Board';
import { nextCall, type Call } from './story';

export type Speed = 0 | 1 | 2;
export type View = 'rock' | 'trade';
type Listener = (events: readonly GameEvent[]) => void;

const NOTE_SECONDS = 3.2;
const REDRAW_SECONDS = 0.12;

export class Session {
  readonly state: GameState;
  heard: readonly string[];
  speed: Speed = 1;
  view: View = 'rock';
  look: Look = { kind: null, cell: null };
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
  say(note: string): void { this.note = note; this.#noteFor = NOTE_SECONDS; }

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
  answer(): void {
    if (this.call !== null) this.heard = [...this.heard, this.call.id];
    this.call = null;
    this.#ring();
    this.changed();
  }

  #tell(events: readonly GameEvent[]): void {
    for (const event of events) {
      if (event.type === 'arrived') this.say(`${event.people} new ${event.people === 1 ? 'person has' : 'people have'} moved in.`);
      if (event.type === 'left') this.say(`${event.people} ${event.people === 1 ? 'person has' : 'people have'} left the colony.`);
      if (event.type === 'destroyed') this.say('A building has been destroyed.');
      if (event.type === 'raidOver') this.say('The sky is clear.');
      if (event.type === 'built') { const b = at(this.state, event.cell); if (b !== undefined) this.say(`${BUILDINGS[b.kind].name} is running.`); }
      if (event.type === 'loan') this.say('300 credits from Marlow. The next 15 crates are Helion’s.');
    }
    for (const listener of this.#listeners) listener(events);
  }

  setSpeed(speed: Speed): void { this.speed = speed; this.changed(); }
  open(view: View): void { this.view = view; this.look = { kind: null, cell: null }; this.changed(); }
  setMenu(open: boolean): void { this.menu = open; this.changed(); }
  clear(): void { this.look = { kind: null, cell: null }; this.changed(); }

  choose(kind: Kind): void {
    const cell = this.look.cell, keep = cell !== null && fits(this.state, kind, cell);
    this.look = this.look.kind === kind ? { kind: null, cell: null } : { kind, cell: keep ? cell : null };
    this.#noteFor = 0; this.note = '';
    this.changed();
  }

  /** A tap on the ground. Either half of "what" and "where" may come first. Returns false when it was refused. */
  pick(cell: number): boolean {
    const { kind } = this.look, state = this.state, standing = at(state, cell);
    this.view = 'rock';
    let fine = true;
    if (standing !== undefined) this.look = this.look.kind === null && this.look.cell === cell ? { kind: null, cell: null } : { kind: null, cell };
    else if (kind !== null && fits(state, kind, cell)) this.look = { kind, cell };
    else if (kind !== null) {
      this.say(kind === 'mine' ? 'A mine needs an ore seam.' : kind === 'water' ? 'Waterworks need ice.' : 'That ground is taken.');
      fine = false;
    } else {
      const seam = state.site.seams[cell];
      if (state.site.craters.includes(cell)) { this.say('A crater. Nothing can stand here.'); fine = false; }
      else if (seam === 'ice') this.look = { kind: 'water', cell };
      else if (seam !== null && seam !== undefined) { this.look = { kind: 'mine', cell }; this.say(`${ORE[seam].name}, about ${ORE[seam].price} credits a crate.`); }
      else this.look = { kind: null, cell };
    }
    this.changed();
    return fine;
  }

  /** Why the building in hand cannot go up here, or null when it can. */
  get trouble(): string | null { return this.look.kind === null ? null : lacking(this.state, this.look.kind); }
  build(): boolean {
    const { kind, cell } = this.look;
    if (kind === null || cell === null || !canBuild(this.state, kind, cell)) return false;
    // The building stays in hand, so that several can go up in a row.
    this.look = { kind, cell: null };
    return this.send({ type: 'build', kind, cell });
  }
  get day(): number { return this.state.tick / DAY; }
}
