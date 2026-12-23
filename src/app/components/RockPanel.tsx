import type { ReactElement } from 'react';
import { digging, doubledMines, effectHere, fits, isNoisy, lacking, oreUnder } from '@game/colony';
import { BUILDINGS, ORE, REPAIR, type Kind } from '@game/content';
import { at, contractOf, finished, type Building, type GameState } from '@game/state';
import { urlOf } from '@render/pictures';
import type { Session } from '../Session';
import { useSure } from './useSure';

export const picture = (kind: Kind): string => urlOf(kind === 'command' ? 'command' : `icon-${kind}`);

function describe(state: GameState, b: Building): string {
  if (!finished(b)) return 'Being built.';
  if (b.hurt) return 'Damaged. Another hit will destroy it.';
  if (!b.on) return 'Stopped: not enough power or workers.';
  const ore = oreUnder(state, b.cell);
  if (b.kind === 'mine' && ore !== null) return digging(state) === 0 ? 'Stopped by the red alert.' : `Digs ${doubledMines(state).has(b.id) ? 2 : 1} ${ORE[ore].name.toLowerCase()} a day.`;
  if (b.kind === 'habitat') return isNoisy(state, b.cell) ? 'Houses 3. The machines next door are loud.' : 'Houses 6.';
  if (b.kind === 'shield') return b.restUntil > state.tick ? 'Resting after three hits.' : `Ready for ${3 - b.hits} more ${b.hits === 2 ? 'hit' : 'hits'}.`;
  return BUILDINGS[b.kind].rule;
}

function Standing({ session, building: b }: { readonly session: Session; readonly building: Building }): ReactElement {
  const { asked: sure, ask } = useSure<'scrap'>(), { state } = session, half = BUILDINGS[b.kind].cost / 2;
  return (
    <section className="detail" aria-label={BUILDINGS[b.kind].name}>
      <img src={picture(b.kind)} alt="" />
      <div className="words"><h2>{BUILDINGS[b.kind].name}</h2><p>{describe(state, b)}</p></div>
      <div className="actions">
        <button type="button" className="go dim" onClick={() => { session.clear(); }}>Close</button>
        {b.kind !== 'command' && (
          <button type="button" className={`go ${sure !== null ? 'hot' : 'dim'}`} onClick={() => { ask('scrap', () => { session.send({ type: 'scrap', cell: b.cell }); session.clear(); }); }}>
            {sure !== null ? 'Really scrap it?' : `Scrap for ${half}`}
          </button>
        )}
        {b.hurt && <button type="button" className="go" disabled={state.credits < REPAIR} onClick={() => { session.send({ type: 'repair', cell: b.cell }); }}>Repair, {REPAIR}</button>}
      </div>
    </section>
  );
}

function Confirm({ session, kind, cell }: { readonly session: Session; readonly kind: Kind; readonly cell: number }): ReactElement {
  const { trouble, state } = session, ore = oreUnder(state, cell);
  return (
    <section className="detail" aria-label={`Build ${BUILDINGS[kind].name}`}>
      <img src={picture(kind)} alt="" />
      <div className="words">
        <h2>{kind === 'mine' && ore !== null ? `${ORE[ore].name} mine` : BUILDINGS[kind].name}</h2>
        <p>{effectHere(state, kind, cell)}</p>
        {trouble !== null && <p className="red">{trouble}</p>}
      </div>
      <div className="actions">
        <button type="button" className="go dim" onClick={() => { session.clear(); }}>Cancel</button>
        <button type="button" className="go" data-testid="build" disabled={trouble !== null} onClick={() => { session.build(); }}>Build for {BUILDINGS[kind].cost}</button>
      </div>
    </section>
  );
}

export function RockPanel({ session }: { readonly session: Session }): ReactElement {
  const { state, look } = session, standing = look.cell === null ? undefined : at(state, look.cell);
  if (standing !== undefined) return <Standing key={standing.id} session={session} building={standing} />;
  if (look.kind !== null && look.cell !== null) return <Confirm session={session} kind={look.kind} cell={look.cell} />;
  return (
    <div className="tray" role="group" aria-label="Buildings">
      {contractOf(state).buildings.map((kind) => {
        const def = BUILDINGS[kind], without = lacking(state, kind), wrong = look.cell !== null && !fits(state, kind, look.cell);
        return (
          <button type="button" key={kind} className={`card ${look.kind === kind ? 'on' : ''} ${without !== null || wrong ? 'off' : ''}`} aria-pressed={look.kind === kind} onClick={() => { session.choose(kind); }}>
            <img src={picture(kind)} alt="" draggable={false} />
            <b>{def.name}</b>
            <span className={without === null ? 'amber' : 'red'}>{without ?? `${def.cost} cr`}</span>
          </button>
        );
      })}
    </div>
  );
}
