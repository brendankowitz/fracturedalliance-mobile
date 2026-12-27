/** What the miners dug up, and what becomes of it: Helion's money now, or something to show people later. */
import { useState, type ReactElement } from 'react';
import { FURNACE_PAYS, type Burnable } from '@game/tale';
import { undecided } from '@progress/profile';
import { useLeaving, useSpeech } from '../audio/useSpeech';
import type { Game } from '../Game';
import { taleWords } from '../story/told';
import { Said } from './Calling';
import { fromTop } from './useSheet';
import { useSure } from './useSure';

/** It stays on the screen while the answer is taken in, so it is asked only once which one this is. */
export function RecordingScreen({ game }: { readonly game: Game }): ReactElement | null {
  const [n] = useState<Burnable | null>(() => undecided(game.profile)), { asked, ask, forget } = useSure<'burn'>(), { RECORDINGS, FURNACE, voicesOn, written } = taleWords();
  const recording = n === null ? undefined : RECORDINGS[n];
  useLeaving();
  useSpeech(recording === undefined ? [] : voicesOn(recording));
  if (n === null || recording === undefined) return null;
  return (
    <div className="over solid" ref={fromTop}>
      <div className="metal sheet recording">
        <div className="led center"><p className="amber">Your miners found this</p></div>
        <article className="plate"><h2>{recording.title}</h2>{written(recording).map((line, at) => <p key={at}>{line}</p>)}<p className="faint">{recording.after}</p></article>
        <Said talk={{ who: 'marlow', lines: FURNACE[n] }} at={game.profile} />
        <button type="button" className={`go whole ${asked === null ? '' : 'dim'}`} data-testid="keep" autoFocus onClick={() => { game.decide('kept'); }}>Keep it<small>It pays nothing. It is evidence of that night</small></button>
        <button type="button" className={`go whole ${asked === null ? 'dim' : 'hot'}`} data-testid="burn" onBlur={forget} onClick={() => { ask('burn', () => { game.decide('burned'); }); }}>
          {asked === null ? 'Burn it' : `Really burn it for ${FURNACE_PAYS} credits?`}<small>{asked === null ? `Helion pays ${FURNACE_PAYS} when the next contract begins` : 'It is gone for good, and can never prove anything'}</small>
        </button>
      </div>
    </div>
  );
}
