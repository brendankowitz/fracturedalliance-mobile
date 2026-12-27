/** Odo leaves, and does not come home. The picture is on the canvas. Whoever comes back after a break only hears the news. */
import { useState, type ReactElement } from 'react';
import { PARTING } from '@render/paths';
import type { Said } from '../../story/tale/parting';
import type { Game } from '../Game';
import { called } from '../rockName';
import { taleWords } from '../story/told';
import { faceOf, speakerOf } from '../story/who';
import { Badge } from './Calling';
import { Portrait } from './Portrait';

function OnTheLine({ game, said: { who, words, reply }, go }: { readonly game: Game; readonly said: Said; readonly go: () => void }): ReactElement {
  const { profile } = game, { name, from } = speakerOf(who, profile), face = faceOf(who, profile);
  const speech = <div className="led speech">{Object.values(words).map((line) => <p key={line}>{called(line)}</p>)}</div>, answer = <button type="button" className="go whole" data-testid="answer" autoFocus onClick={go}>{reply}</button>;
  return (
    <div className={`over solid ${face === null ? '' : 'on-screen'}`} role="dialog" aria-modal="true" aria-label={`Call from ${name}`}>
      {face !== null && <Portrait who={face} />}
      <div className="metal sheet call">
        <div className="led caller">{face === null && <Badge />}<div><h2>{name}</h2><p className="blue">{from}</p></div></div>
        {speech}{answer}
      </div>
    </div>
  );
}

export function PartingScreen({ game }: { readonly game: Game }): ReactElement {
  const { GOODBYE, SEEN, NEWS } = taleWords().PARTING, { parting } = game, [heard, setHeard] = useState(0), news = NEWS[heard];
  if (parting === 'goodbye') return <OnTheLine game={game} said={GOODBYE} go={() => { game.castOff(); }} />;
  if (parting !== 'news') return (
    <div className="flight" data-testid="parting">
      {parting >= PARTING.hit && parting < PARTING.said ? null : <div className="led bound"><p role="status">{Object.values(parting < PARTING.hit ? SEEN.before : SEEN.after)}</p></div>}
      <div className="spacer" />
      <button type="button" className="go dim" data-testid="skip" onClick={() => { game.hearNews(); }}>Skip</button>
    </div>
  );
  return news === undefined ? <></> : <OnTheLine key={heard} game={game} said={news} go={() => { game.cue('tap'); if (heard + 1 < NEWS.length) setHeard(heard + 1); else game.parted(); }} />;
}
