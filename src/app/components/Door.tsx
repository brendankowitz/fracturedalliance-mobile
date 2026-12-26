/** At the courthouse: the record, the choice between three endings, and the voices of those who have something to say about it. */
import { useState, type ReactElement } from 'react';
import { enginesOn } from '@game/move';
import { BROADCAST_DAYS } from '@game/court';
import type { Building, GameState } from '@game/state';
import { shootsShips, TURRETS, turretStats } from '@game/turrets';
import { AT_THE_DOOR, ENDINGS, type EndingId } from '../../story/endings';
import { WHOLE_NIGHT } from '../../story/plates';
import { TRUTHS } from '../../story/truths';
import { called } from '../rockName';
import type { Session } from '../Session';
import { voice } from '../story/contract-7';
import { speakerOf } from '../story/who';
import { guns } from '../tells/words';
import { Pages, talks } from './Pages';
import './ending.css';

const ALL = Object.keys(ENDINGS) as EndingId[];
/** What our guns do to ships, counted in twin turrets. It takes three to hold out. */
const strength = (guards: readonly Building[]): number => guards.reduce((sum, { kind }) => { const { damage = 0, every = 1 } = turretStats(kind) ?? {}; return sum + TURRETS.turret.every * damage / every; }, 0);
const ENOUGH = 3;
/** How it looks from here, before anything is chosen. */
function looks(state: GameState, how: EndingId): { readonly line: string; readonly good: boolean } {
  const engines = enginesOn(state), guards = state.rocks[0].buildings.filter((b) => b.on && shootsShips(b)), armed = strength(guards) >= ENOUGH, have = `We have ${guns({ buildings: guards })}.`;
  switch (how) {
    case 'ram': return { line: engines === 0 ? 'One flight. No engine runs, but from here we fall in by ourselves.' : 'One flight. An engine gets us there sooner, but from here we would fall in without one.', good: true };
    case 'tell': return { line: `4 raids in ${BROADCAST_DAYS} days, the last of 4 ships. ${have}`, good: armed };
    case 'sell': return { line: engines === 0 ? 'We have to fly there, and no engine runs.' : `A flight across the map, with 2 ships after us every 5 days, and no turning back. ${have}`, good: engines > 0 && armed };
  }
}

function Choice({ session }: { readonly session: Session }): ReactElement {
  const [chosen, choose] = useState<EndingId | null>(null), [sure, setSure] = useState(false), { state } = session;
  if (chosen !== null && sure) return (
    <Pages key={chosen} pages={talks(ENDINGS[chosen].before)} then={{ name: { ram: 'Fly into it', tell: 'Start reading', sell: 'Take it to them' }[chosen], go: () => { session.send({ type: 'finish', how: chosen }); if (session.speed === 0) session.setSpeed(1); } }}>
      <button type="button" className="go dim whole" onClick={() => { setSure(false); }}>No, wait</button>
    </Pages>
  );
  return (
    <>
      <div className="ways">
        {ALL.map((id) => {
          const { name, means } = ENDINGS[id], { line, good } = looks(state, id);
          return <button type="button" key={id} className={`option way ${id === chosen ? 'on' : ''}`} aria-pressed={id === chosen} data-testid={`way-${id}`} onClick={() => { choose(id); }}><b>{name}</b><span>{called(means)}</span><small className={good ? 'green' : 'amber'}>{line}</small></button>;
        })}
      </div>
      <button type="button" className="go whole" data-testid="decide" disabled={chosen === null} onClick={() => { setSure(true); }}>{chosen === null ? 'Choose how it ends' : ENDINGS[chosen].name}</button>
      <button type="button" className="go dim whole" data-testid="not-yet" onClick={() => { session.leaveDoor(); }}>Not yet<small>The clock has stopped counting. We can build first</small></button>
    </>
  );
}

/** The first time down, the whole night is read before there is anything to choose. */
export function DoorSheet({ session }: { readonly session: Session }): ReactElement {
  const { court } = session.state, night = WHOLE_NIGHT[court.truth], truth = TRUTHS.find(({ id }) => id === court.truth);
  return (
    <div className="over door" role="dialog" aria-modal="true" aria-label="In the courthouse">
      <div className="metal sheet call">
        {session.hasRead ? <><div className="led center"><h2>The record is on the table</h2><p>What happens to it now is up to you.</p></div><Choice session={session} /></> : (
          <Pages then={{ name: 'What shall we do with it?', go: () => { session.read(); } }} pages={[
            <article className="plate" key="night"><h2>{night.title}</h2>{night.lines.map((line) => <p key={line}>{line}</p>)}</article>,
            <article className="plate" key="after"><h2>{truth?.name}</h2><p>{night.after}</p></article>,
            ...talks(court.named ? [] : truth?.reveal ?? []), ...talks(AT_THE_DOOR),
          ]} />
        )}
      </div>
    </div>
  );
}
/** The way back down, for whoever wanted to build first. */
export const DoorButton = ({ session }: { readonly session: Session }): ReactElement => <button type="button" className="go down" data-testid="door" onClick={() => { session.toDoor(); }}>Down to the record<small>Choose how this ends</small></button>;

/** Somebody on the radio during the last act. Nothing waits for them. */
/** Over the rock it goes away again after a while, because there are raiders to be seen behind it. */
export function Voices({ state }: { readonly state: GameState }): ReactElement | null {
  const talk = voice(state);
  return talk === null ? null : <div className={`led voices ${state.court.phase === 'ram' ? '' : 'passing'}`} role="status" key={talk.lines[0]} data-testid="voices"><b className="blue">{speakerOf(talk.who, state).name}</b>{talk.lines.map((line) => <p key={line}>{called(line)}</p>)}</div>;
}
