/** Who the next charter is for. One of three, and the others are other stories. */
import { useEffect, useState, type ReactElement } from 'react';
import { codeOf, seedOf } from '@game/code';
import { NEW_TALE } from '@game/tale';
import { canSkipAhead, captainsFor, isUntouched } from '@progress/profile';
import { CAPTAINS, type CaptainId } from '../../story/captains';
import { speech } from '../audio/speech';
import { useLeaving, useSpeech } from '../audio/useSpeech';
import type { Game } from '../Game';
import { giftOf } from '../names';
import { rockName } from '../rockName';
import { CodeEntry } from './CodeEntry';
import { Deck, Flaw } from './Deck';
import { Figure } from './Figure';
import { Naming } from './Naming';
import { useSure } from './useSure';

const ENDS = <>End the charter you are in?<small>You keep what you have found, and lose the way you have come</small></>;

export function CaptainScreen({ game }: { readonly game: Game }): ReactElement {
  const three = captainsFor(game.offer), [chosen, setChosen] = useState<CaptainId | null>(null), [met, setMet] = useState<readonly CaptainId[]>([]), [typing, setTyping] = useState(false), { asked, ask, forget } = useSure<'leave' | 'ahead'>(), [name, setName] = useState(rockName.is);
  const id = chosen !== null && three.includes(chosen) ? chosen : three[0] ?? 'union', captain = CAPTAINS[id], first = isUntouched(game.profile), old = game.profile.tale === null, ahead = canSkipAhead(game.profile);
  useLeaving();
  // All three are fetched, so that whoever is tapped speaks at once.
  useEffect(() => { speech.ready(captainsFor(game.offer).map((each) => `pick-${each}`)); }, [game.offer]);
  // Whoever is looked at for the first time speaks, and whoever spoke before stops, also for one who has spoken already.
  useSpeech(met.includes(id) ? [] : [`pick-${id}`]);
  const look = (next: CaptainId | null): void => { if (next !== id) setMet([...met, id]); setChosen(next); };
  // Only a charter that could still be won is worth a question.
  const ends = !first && game.profile.licences > 0 && game.profile.ending === null && game.profile.ended === null, unnamed = game.profile.ending === 'ram' && !game.named;
  const sign = (skip: boolean): void => { if (!unnamed || game.callRock(name)) game.startCharter(id, skip); }, go = (skip: boolean): void => { if (ends) ask(skip ? 'ahead' : 'leave', () => { sign(skip); }); else sign(skip); };
  return (
    <Deck game={game} label="Choose your captain" hero={<div className="room"><div key={id} className="bust"><Figure who={id} /></div></div>}>
      {typing ? <CodeEntry read={seedOf} use={(seed) => { game.offerCharter(seed); setTyping(false); look(null); }} close={() => { setTyping(false); }} /> : (
        <>
          <div className="led about">
            <h2>{captain.name}</h2>
            <p className="amber">“{captain.says}”</p>
            <p>{captain.about.join(' ')}</p>
            <p className="green">{giftOf(id, NEW_TALE)}</p>
            <p><Flaw captain={id} /></p>
          </div>
          <div className="faces" role="group" aria-label="Captains">
            {three.map((other) => (
              <button type="button" key={other} className={other === id ? 'on' : ''} aria-pressed={other === id} aria-label={CAPTAINS[other].name} onClick={() => { look(other); forget(); }}><Figure who={other} habit={other === id} name={CAPTAINS[other].name} /></button>
            ))}
          </div>
          {old && <p className="aside">{ends ? 'A new charter tells a new story and ends the old one for good.' : 'A new charter tells a new story.'} What you found is kept.</p>}
          {unnamed && <Naming name={name} change={setName} />}
          <button type="button" className={`go whole ${asked === 'leave' ? 'hot' : ''}`} data-testid="sign" onClick={() => { go(false); }}>
            {asked === 'leave' ? ENDS : `Sign on as ${captain.name.replace('The', 'the')}`}
          </button>
          {ahead && <button type="button" className={`go whole ${asked === 'ahead' ? 'hot' : 'dim'}`} onClick={() => { go(true); }}>{asked === 'ahead' ? ENDS : <>Start at contract 3<small>{old ? 'With two blueprints, but without how the story begins' : 'Two blueprints. Recordings one and two are kept'}</small></>}</button>}
          <div className="actions">
            <button type="button" className="go dim" onClick={() => { game.title(); }}>Back</button>
            <button type="button" className="go dim" onClick={() => { setTyping(true); }}>Belt code<small>{codeOf(game.offer) ?? 'Use a friend\'s'}</small></button>
          </div>
        </>
      )}
    </Deck>
  );
}
