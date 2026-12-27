/** What the last contract of the new story has left behind, and where to go from there. It stays until the next charter begins. */
import { useEffect, useState, type ReactElement } from 'react';
import { BELT_AFTER, ENDS, hasSeen, wasOpen } from '@progress/profile';
import type { Game } from '../Game';
import { taleWords } from '../story/told';
import { Deck } from './Deck';
import { LastPicture } from './LastPicture';

/** Seconds in which nothing here can be pressed yet. Another tap on the button before was not meant for whatever is in its place. */
const DEAF = 0.7;

export function EndedScreen({ game }: { readonly game: Game }): ReactElement | null {
  const { profile } = game, { ended } = profile, [awake, wake] = useState(false);
  useEffect(() => { const clock = setTimeout(() => { wake(true); }, DEAF * 1000); return () => { clearTimeout(clock); }; }, []);
  if (ended === null) return null;
  const { AFTER, ANOTHER_WAY, SOMETHING_ELSE, TALE_BELTS, TALE_ENDINGS } = taleWords(), { name, said } = AFTER[ended], belt = BELT_AFTER[ended];
  return (
    <Deck game={game} label={name} hero={<LastPicture end={ended} />}>
      <div className="led center" data-testid="ended">
        <h2>{name}</h2>
        <p>{said}</p>
        <p className="blue">{TALE_ENDINGS[ended].last}</p>
        {ENDS.filter((end) => !hasSeen(profile, end)).map((end) => <p className="faint" key={end}>{wasOpen(profile, end) ? SOMETHING_ELSE : ANOTHER_WAY}</p>)}
      </div>
      <div className="join" inert={!awake}>
        <button type="button" className="go whole" data-testid="new-charter" onClick={() => { game.offerCharter(); }}>A new charter<small>From the first day, or from contract 3</small></button>
        <button type="button" className="go dim whole" data-testid="belt-after" onClick={() => { game.offerBelt(); game.offerScenario(belt); }}>Open belt: {TALE_BELTS[belt].name}<small>It is there from now on</small></button>
        <button type="button" className="go dim whole" onClick={() => { game.title(); }}>Title</button>
      </div>
    </Deck>
  );
}
