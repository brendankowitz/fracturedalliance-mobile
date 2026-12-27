/** Odo leaves, and does not come home. The picture is on the canvas. Whoever comes back after a break only hears the news. */
import { useState, type ReactElement } from 'react';
import { deal, newsHeard } from '@progress/profile';
import { PARTING } from '@render/paths';
import type { Said } from '../../story/tale/parting';
import type { Game } from '../Game';
import { Session } from '../Session';
import { taleWords } from '../story/told';
import { GlassCall } from './glass/GlassCall';

/** The glass reads from a contract how far somebody trusts us. After a break the one that was won is no longer open. */
function OnTheLine({ game, said: { who, words, reply }, go }: { readonly game: Game; readonly said: Said; readonly go: () => void }): ReactElement {
  const [session] = useState(() => game.session ?? new Session(deal(game.profile), game.profile.heard, true)), voiced = Object.keys(words);
  return <GlassCall session={session} call={{ id: voiced.join(), who, lines: Object.values(words), voiced, replies: [{ text: reply, then: [] }] }} answer={go} cue={(name) => { game.cue(name); }} calm={game.calm} />;
}

export function PartingScreen({ game }: { readonly game: Game }): ReactElement {
  const { GOODBYE, SEEN, NEWS } = taleWords().PARTING, { parting } = game, heard = newsHeard(game.profile), news = NEWS[heard];
  if (parting === 'goodbye') return <OnTheLine game={game} said={GOODBYE} go={() => { game.castOff(); }} />;
  if (parting !== 'news') return (
    <div className="flight" data-testid="parting">
      {parting >= PARTING.hit && parting < PARTING.said ? null : <div className="led bound"><p role="status">{Object.values(parting < PARTING.hit ? SEEN.before : SEEN.after)}</p></div>}
      <div className="spacer" />
      <button type="button" className="go dim" data-testid="skip" onClick={() => { game.hearNews(); }}>Skip</button>
    </div>
  );
  return news === undefined ? <></> : <OnTheLine game={game} said={news} go={() => { game.cue('tap'); game.heardNews(NEWS.length); }} />;
}
