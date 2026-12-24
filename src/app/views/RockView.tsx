/** The rock: picking a building and the ground for it, and looking after what stands there. */
import type { ReactElement } from 'react';
import type { Point } from '@game/board';
import { canBuild, costOf, costToBuild, daysLeft, digging, digs, effectHere, fits, housesHere, isNoisy, lacking, oreUnder, ruleOf } from '@game/colony';
import { BUILDINGS, DRILL, ORE, type Kind } from '@game/content';
import { canDeepen, drillCost } from '@game/quick';
import { at, contractOf, finished, type Building, type Colony, type GameState } from '@game/state';
import type { Board } from '@render/Board';
import { urlOf } from '@render/pictures';
import type { CueName } from '../audio/cues';
import { useSure } from '../components/useSure';
import type { Session } from '../Session';
import { days } from '../tells/words';
import type { View } from './view';

const NOTHING = { kind: null, cell: null } as const;
function putDown(session: Session): void { session.looks.board = NOTHING; session.changed(); }

function choose(session: Session, kind: Kind): void {
  const { state, colony, looks } = session, { cell } = looks.board, keep = cell !== null && fits(state, colony, kind, cell);
  looks.board = looks.board.kind === kind ? NOTHING : { kind, cell: keep ? cell : null };
  session.hush();
  session.changed();
}

/** A tap on the ground. Either half of "what" and "where" may come first. Returns false when it was refused. */
function pick(session: Session, cell: number): boolean {
  const { state, colony, looks } = session, { kind } = looks.board, standing = at(colony, cell);
  let fine = true;
  if (standing !== undefined) looks.board = kind === null && looks.board.cell === cell ? NOTHING : { kind: null, cell };
  else if (kind !== null && fits(state, colony, kind, cell)) looks.board = { kind, cell };
  else if (kind !== null) {
    session.say(kind === 'mine' ? 'A mine needs an ore seam.' : kind === 'water' ? 'Waterworks need ice.' : 'That ground is taken.');
    fine = false;
  } else {
    const seam = colony.site.seams[cell];
    if (colony.site.craters.includes(cell)) { session.say('A crater. Nothing can stand here.'); fine = false; }
    else if (seam === 'ice') looks.board = { kind: 'water', cell };
    else if (seam !== null && seam !== undefined) { looks.board = { kind: 'mine', cell }; session.say(`${ORE[seam].name}, about ${ORE[seam].price} credits a crate.`); }
    else looks.board = { kind: null, cell };
  }
  session.changed();
  return fine;
}

/** What a tap does wherever the rock is in sight. Tapping the ground always leads back to the rock's own panel. */
export function tapRock(session: Session, board: Board, { x, y }: Point): CueName | null {
  const what = board.tap(x, y, session.colony), { rock, looks } = session;
  if (what.type === 'ship') { session.send({ type: 'focus', rock, ship: what.ship }); return 'tap'; }
  if (what.type === 'cell') { session.view = 'rock'; return pick(session, what.cell) ? 'tap' : 'refuse'; }
  if (looks.board.cell !== null || looks.board.kind !== null) putDown(session);
  return null;
}

function build(session: Session): void {
  const { state, colony, rock, looks } = session, { kind, cell } = looks.board;
  if (kind === null || cell === null || !canBuild(state, colony, kind, cell)) return;
  // The building stays in hand, so that several can go up in a row.
  looks.board = { kind, cell: null };
  session.send({ type: 'build', rock, kind, cell });
}

const picture = (kind: Kind): string => urlOf(kind === 'command' ? 'command' : `icon-${kind}`);

const drying = (state: GameState, colony: Colony, cell: number): string => { const left = daysLeft(state, colony, cell); return left === null ? '' : `, for ${days(left)} more`; };

function describe(state: GameState, colony: Colony, b: Building): string {
  if (!finished(b)) return 'Being built.';
  if (b.hurt) return 'Damaged. Another hit will destroy it.';
  if (b.kind === 'mine' && oreUnder(colony, b.cell) === null) return 'The seam has run dry. Scrap it, and dig somewhere else.';
  if (!b.on) return 'Stopped: not enough power or workers.';
  const ore = oreUnder(colony, b.cell);
  if (b.kind === 'mine' && ore !== null) return digging(state, colony) === 0 ? 'Stopped by the red alert.' : `Digs ${digs(state, colony, b)} ${ORE[ore].name.toLowerCase()} a day${drying(state, colony, b.cell)}.`;
  if (b.kind === 'habitat') return `Houses ${housesHere(state, colony, b.cell)}.${isNoisy(colony, b.cell) ? ' The machines next door are loud.' : ''}`;
  if (b.kind === 'shield') return b.restUntil > state.tick ? 'Resting after three hits.' : `Ready for ${3 - b.hits} more ${b.hits === 2 ? 'hit' : 'hits'}.`;
  return ruleOf(state, b.kind);
}

function Standing({ session, building: b }: { readonly session: Session; readonly building: Building }): ReactElement {
  const { asked: sure, ask } = useSure<'scrap' | 'drill'>(), { state, colony, rock } = session, half = costOf(state, b.kind) / 2, { repairCost } = state.rules, drill = drillCost(state);
  return (
    <section className="detail" aria-label={BUILDINGS[b.kind].name}>
      <img src={picture(b.kind)} alt="" />
      <div className="words"><h2>{BUILDINGS[b.kind].name}</h2><p>{describe(state, colony, b)}</p></div>
      <div className="actions">
        <button type="button" className="go dim" onClick={() => { putDown(session); }}>Close</button>
        {b.kind !== 'command' && (
          <button type="button" className={`go ${sure === 'scrap' ? 'hot' : 'dim'}`} onClick={() => { ask('scrap', () => { session.send({ type: 'scrap', rock, cell: b.cell }); putDown(session); }); }}>
            {sure === 'scrap' ? 'Really scrap it?' : `Scrap for ${half}`}
          </button>
        )}
        {canDeepen(state, b) && (
          <button type="button" className={`go ${sure === 'drill' ? 'hot' : ''}`} data-testid="drill" disabled={state.credits < drill} onClick={() => { ask('drill', () => { session.send({ type: 'drill', rock, cell: b.cell }); }); }}>
            {sure === 'drill' ? `Pay ${drill}?` : 'Deep drill'}<small>{sure === 'drill' ? 'For good, in this mine' : drill === 0 ? `Free, ${DRILL.crates} more a day` : `${drill} cr, ${DRILL.crates} more a day`}</small>
          </button>
        )}
        {b.hurt && <button type="button" className="go" disabled={state.credits < repairCost} onClick={() => { session.send({ type: 'repair', rock, cell: b.cell }); }}>Repair, {repairCost}</button>}
      </div>
    </section>
  );
}

function Confirm({ session, kind, cell }: { readonly session: Session; readonly kind: Kind; readonly cell: number }): ReactElement {
  const { state, colony } = session, trouble = lacking(state, colony, kind), ore = oreUnder(colony, cell);
  return (
    <section className="detail" aria-label={`Build ${BUILDINGS[kind].name}`}>
      <img src={picture(kind)} alt="" />
      <div className="words">
        <h2>{kind === 'mine' && ore !== null ? `${ORE[ore].name} mine` : BUILDINGS[kind].name}</h2>
        <p>{effectHere(state, colony, kind, cell)}</p>
        {trouble !== null && <p className="red">{trouble}</p>}
      </div>
      <div className="actions">
        <button type="button" className="go dim" onClick={() => { putDown(session); }}>Cancel</button>
        <button type="button" className="go" data-testid="build" disabled={trouble !== null} onClick={() => { build(session); }}>{costToBuild(state, kind) === 0 ? 'Build it free' : `Build for ${costToBuild(state, kind)}`}</button>
      </div>
    </section>
  );
}

function RockPanel({ session }: { readonly session: Session }): ReactElement {
  const { state, colony } = session, look = session.looks.board, standing = look.cell === null ? undefined : at(colony, look.cell);
  if (standing !== undefined) return <Standing key={standing.id} session={session} building={standing} />;
  if (look.kind !== null && look.cell !== null) return <Confirm session={session} kind={look.kind} cell={look.cell} />;
  return (
    <div className="tray" role="group" aria-label="Buildings">
      {contractOf(state).buildings.map((kind) => {
        const def = BUILDINGS[kind], without = lacking(state, colony, kind), wrong = look.cell !== null && !fits(state, colony, kind, look.cell);
        return (
          <button type="button" key={kind} className={`card ${look.kind === kind ? 'on' : ''} ${without !== null || wrong ? 'off' : ''}`} aria-pressed={look.kind === kind} onClick={() => { choose(session, kind); }}>
            <img src={picture(kind)} alt="" draggable={false} />
            <b>{def.name}</b>
            <span className={without === null ? 'amber' : 'red'}>{without ?? (costToBuild(state, kind) === 0 ? 'Free' : `${costToBuild(state, kind)} cr`)}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Every state of this panel is as tall as the others, so that the rock never jumps. */
const RockSlot = ({ session }: { readonly session: Session }): ReactElement => <div className="slot"><RockPanel session={session} /></div>;

export const rockView: View<'board'> = { id: 'rock', button: { name: 'Rock', icon: 'rock' }, scene: 'board', Panel: RockSlot, tap: tapRock };
