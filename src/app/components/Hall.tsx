/** What lies over the courthouse from inside: who speaks, the record that we came for, and what we say to it. The room above it is Odo's. */
import { useEffect, useRef, type ReactElement } from 'react';
import { urlOf } from '@render/pictures';
import type { Game } from '../Game';
import type { Reading } from '../story/tale/hall';
import { faceOf, type Chapter } from '../story/who';
import { called } from '../rockName';
import { Emblem } from './glass/Emblem';
import { LOOKS, lookFor } from './glass/looks';
import { Portrait } from './Portrait';
import './hall.css';

export function HallOver({ game, reading }: { readonly game: Game; readonly reading: Reading }): ReactElement {
  const { step, talk, waits, recording, heard, plays, turn } = reading, panel = useRef<HTMLDivElement>(null), at: Chapter = game.profile;
  // The room keeps clear of the panel, but not of the page that is held up in front of it.
  useEffect(() => { const box = panel.current; if (box !== null) game.leave(0, step !== undefined && 'page' in step ? 0 : box.offsetHeight); }, [game, step, heard]);
  const who = talk === null || talk.who === 'somebody' ? null : talk.who, face = who === null ? null : faceOf(who, at), look = who === null ? 'somebody' : lookFor({ who, ...(talk?.look === undefined ? {} : { look: talk.look }) }, at), { name, badge } = LOOKS[look], next = waits && <button type="button" className="go whole" data-testid="on" autoFocus onClick={() => { reading.tap(); }}>Go on</button>;
  return (
    <div className="hall" data-testid="hall" onClick={(event) => { if (event.target === event.currentTarget) reading.tap(); }}>
      {step !== undefined && 'page' in step && (
        <article className="plate record" key={`page ${String(turn)}`} data-testid="record"><h2>{step.page.title}</h2>{step.page.lines.map((line) => <p key={line}>{line}</p>)}</article>
      )}
      <div ref={panel} className="metal sheet call" key={`panel ${String(turn)}`} role="dialog" aria-label="In the courthouse">
        {talk !== null && (
          <div className="led said" role="status" data-testid="hall-says">
            {face === null ? <span className="face sign">{badge === undefined ? <Emblem look={look} /> : <img src={urlOf(badge)} alt="" />}</span> : <Portrait who={face} close />}
            <div><b className="blue">{name}</b>{talk.lines.map((line) => <p key={line}>{called(line)}</p>)}{talk.plain !== undefined && <p className="amber plain">{talk.plain}</p>}</div>
          </div>
        )}
        {step !== undefined && 'recording' in step && (
          <div className="led tape" role="status" data-testid="tape">
            <b className="amber">{recording.title}</b><small>{recording.from}</small>
            {recording.heard.slice(0, heard).map((sound) => ('noise' in sound ? <p key={sound.noise} className="noise">{sound.noise}</p> : <p key={sound.id}>“{sound.text}”</p>))}
            {!plays && <p className="amber plain">{recording.after}</p>}
          </div>
        )}
        {talk?.replies?.map(({ text }, n) => <button type="button" className="go whole" key={text} data-testid="answer" autoFocus={n === 0} onClick={() => { reading.answer(n); }}>{text}</button>)}
        {next}
        {plays && <button type="button" className="go dim whole" data-testid="hear" onClick={() => { reading.tap(); }}>Read ahead</button>}
      </div>
    </div>
  );
}
