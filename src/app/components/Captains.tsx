/** Who the next charter is for. One of three, and the others are other stories. */
import { useState, type ReactElement } from 'react';
import { codeOf, seedOf } from '@game/code';
import { canSkipAhead, captainsFor, isUntouched } from '@progress/profile';
import { CAPTAINS, type CaptainId } from '../../story/captains';
import type { Game } from '../Game';
import { CodeEntry } from './CodeEntry';
import { Deck, Flaw } from './Deck';
import { Figure } from './Figure';
import { useSure } from './useSure';

const ENDS = <>End the charter you are in?<small>You keep your plates, and lose the way you have come</small></>;

export function CaptainScreen({ game }: { readonly game: Game }): ReactElement {
  const three = captainsFor(game.offer), [chosen, setChosen] = useState<CaptainId | null>(null), [typing, setTyping] = useState(false), { asked, ask, forget } = useSure<'leave' | 'ahead'>();
  const id = chosen !== null && three.includes(chosen) ? chosen : three[0] ?? 'union', captain = CAPTAINS[id], first = isUntouched(game.profile), ahead = canSkipAhead(game.profile);
  // Only a charter that could still be won is worth a question.
  const ends = !first && game.profile.licences > 0;
  const go = (skip: boolean): void => { if (ends) ask(skip ? 'ahead' : 'leave', () => { game.startCharter(id, skip); }); else game.startCharter(id, skip); };
  return (
    <Deck game={game} label="Choose your captain" hero={<div className="room"><div key={id} className="bust"><Figure who={id} /></div></div>}>
      {typing ? <CodeEntry read={seedOf} use={(seed) => { game.offerCharter(seed); setTyping(false); setChosen(null); }} close={() => { setTyping(false); }} /> : (
        <>
          <div className="led about">
            <h2>{captain.name}</h2>
            <p>{captain.about.join(' ')}</p>
            <p className="green">{captain.gift}</p>
            <p><Flaw captain={id} /></p>
          </div>
          <div className="faces" role="group" aria-label="Captains">
            {three.map((other) => (
              <button type="button" key={other} className={other === id ? 'on' : ''} aria-pressed={other === id} aria-label={CAPTAINS[other].name} onClick={() => { setChosen(other); forget(); }}><Figure who={other} habit={other === id} name={CAPTAINS[other].name} /></button>
            ))}
          </div>
          <button type="button" className={`go whole ${asked === 'leave' ? 'hot' : ''}`} data-testid="sign" onClick={() => { go(false); }}>
            {asked === 'leave' ? ENDS : `Sign on as ${captain.name.replace('The', 'the')}`}
          </button>
          {ahead && <button type="button" className={`go whole ${asked === 'ahead' ? 'hot' : 'dim'}`} onClick={() => { go(true); }}>{asked === 'ahead' ? ENDS : <>Start at contract 4<small>With two blueprints, because you have been there</small></>}</button>}
          <div className="actions">
            <button type="button" className="go dim" onClick={() => { game.title(); }}>Back</button>
            <button type="button" className="go dim" onClick={() => { setTyping(true); }}>Belt code<small>{codeOf(game.offer) ?? 'Use a friend\'s'}</small></button>
          </div>
        </>
      )}
    </Deck>
  );
}
