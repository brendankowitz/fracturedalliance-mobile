import type { ReactElement } from 'react';
import { CONTRACTS, nextContracts } from '@game/contracts';
import { goalLine } from '@game/goal';
import { contractOf, deadlineOf } from '@game/state';
import { LICENCES } from '@progress/profile';
import type { Game } from '../Game';
import type { Session } from '../Session';
import { lastWord, plateOf } from '../story';
import { Said } from './Calling';
import { Icon } from './icons';
import { useSure } from './useSure';

function Licences({ left }: { readonly left: number }): ReactElement {
  return <div className="licences" role="img" aria-label={`${left} of ${LICENCES} licences left`}>{Array.from({ length: LICENCES }, (_, n) => <span key={n} className={n < left ? 'amber' : 'gone'}><Icon name="licence" /></span>)}</div>;
}

export function MenuSheet({ game, session }: { readonly game: Game; readonly session: Session }): ReactElement {
  const { asked: sure, ask } = useSure<'give up'>(), { state } = session, contract = contractOf(state);
  return (
    <div className="over" role="dialog" aria-modal="true" aria-label="Menu">
      <div className="metal sheet">
        <div className="led center"><h2>{contract.name}</h2><p>{goalLine(contract.goal)} by day {deadlineOf(state)}.</p><Licences left={game.profile.licences} /></div>
        <button type="button" className="go whole" autoFocus onClick={() => { session.setMenu(false); }}>Back to the rock</button>
        <button type="button" className="go dim whole" onClick={() => { game.setSound(!game.profile.settings.sound); }}>Sound: {game.profile.settings.sound ? 'on' : 'off'}</button>
        <button type="button" className="go dim whole" onClick={() => { game.title(); }}>Save and leave</button>
        <button type="button" className={`go whole ${sure !== null ? 'hot' : 'dim'}`} onClick={() => { ask('give up', () => { game.giveUp(); }); }}>{sure !== null ? 'Lose a licence and give up?' : 'Give up this contract'}</button>
      </div>
    </div>
  );
}

export function Title({ game }: { readonly game: Game }): ReactElement {
  const { profile } = game, contract = CONTRACTS[profile.contract];
  return (
    <div className="title">
      <h1><span>Fractured</span>Alliance</h1>
      <div className="spacer" />
      <div className="metal sheet foot">
        <div className="led center"><p className="amber">Contract {Number.parseInt(profile.contract)}: {contract.name}</p><p>{goalLine(contract.goal)} by day {contract.deadline}.</p><Licences left={profile.licences} /></div>
        <button type="button" className="go whole" data-testid="start" onClick={() => { game.play(); }}>{profile.run !== null ? 'Carry on' : 'Start'}</button>
        {!game.kept && <p className="aside">Your save is from a newer version of the game. It is safe, but nothing you do here will be kept. Reload to get the new version.</p>}
        <button type="button" className="go dim whole" onClick={() => { game.setSound(!profile.settings.sound); }}>Sound: {profile.settings.sound ? 'on' : 'off'}</button>
      </div>
    </div>
  );
}

export function FlightOver({ game }: { readonly game: Game }): ReactElement {
  const across = (event: { clientX: number; currentTarget: HTMLElement }): void => {
    const box = event.currentTarget.getBoundingClientRect();
    game.steer(((event.clientX - box.left) / box.width) * 2 - 1);
  };
  return (
    <div className="flight" data-testid="flight" onPointerDown={across} onPointerMove={(e) => { if (e.buttons > 0 || e.pointerType === 'touch') across(e); }}>
      <div className="led center"><p className="amber" role="status">{game.flightNote}</p><p>Beacons lit: {game.lit} of 3</p></div>
      <div className="spacer" />
      <button type="button" className="go dim" data-testid="skip" onClick={() => { game.landed(); }}>Skip</button>
    </div>
  );
}

export function PlateScreen({ game }: { readonly game: Game }): ReactElement | null {
  const { outcome } = game;
  if (outcome === null) return null;
  const plate = plateOf(outcome.contract, game.profile.truth), shipped = CONTRACTS[outcome.contract].goal.kind === 'ship';
  return (
    <div className="over solid">
      <div className="metal sheet">
        <div className="led center"><p className="green">Contract complete</p><h2>{shipped ? `${outcome.goal.done} crates` : outcome.goal.text}, day {outcome.day}</h2><p>Best: day {game.profile.best[outcome.contract] ?? outcome.day}</p></div>
        <article className="plate">
          <h2>{plate.title}</h2><p className="faint">Your miners found this.</p>
          {plate.lines.map((line) => <p key={line}>{line}</p>)}
        </article>
        <p className="aside">{plate.after}</p>
        <Said talk={lastWord(outcome.contract, 'won')} />
        <button type="button" className="go whole" data-testid="onward" autoFocus onClick={() => { game.afterPlate(); }}>{nextContracts(outcome.contract).length > 0 ? 'Next contract' : 'Keep the plate'}</button>
      </div>
    </div>
  );
}

export function LostScreen({ game }: { readonly game: Game }): ReactElement {
  const { outcome, profile } = game, over = profile.licences <= 0;
  return (
    <div className="over solid">
      <div className="metal sheet">
        <div className="led center">
          <h2 className="red">{over ? 'Your charter is over' : 'Contract lost'}</h2>
          {outcome !== null && <p>{outcome.reason === 'command' ? 'The command centre is gone.' : CONTRACTS[outcome.contract].goal.kind === 'ship' ? `${outcome.goal.done} of ${outcome.goal.of} crates shipped.` : `${outcome.goal.text}.`}</p>}
          <Licences left={profile.licences} />
          <p>{over ? 'No licences left. You keep every plate you have found.' : 'The next rock has its ore in different places.'}</p>
        </div>
        {outcome !== null && outcome.reason !== 'gaveUp' && <Said talk={lastWord(outcome.contract, outcome.reason)} />}
        <button type="button" className="go whole" data-testid="again" autoFocus onClick={() => { if (over) game.startAgain(); else game.play(); }}>{over ? 'Start a new charter' : 'Try again'}</button>
        <button type="button" className="go dim whole" onClick={() => { game.title(); }}>Title</button>
      </div>
    </div>
  );
}

const COUNT = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six'] as const, LAST_CONTRACT = 7;
export function EndScreen({ game }: { readonly game: Game }): ReactElement {
  const { contract } = game.profile, left = LAST_CONTRACT - Number.parseInt(contract);
  return (
    <div className="over solid">
      <div className="metal sheet">
        <div className="led center"><h2>That is as far as the charts go</h2><p>{COUNT[left]} more {left === 1 ? 'contract' : 'contracts'}, the open belt and the other companies are still to come. Your plates are safe.</p></div>
        <button type="button" className="go whole" autoFocus onClick={() => { game.play(); }}>Play {CONTRACTS[contract].name} on a new rock</button>
        <button type="button" className="go dim whole" onClick={() => { game.startAgain(); }}>Start a new charter</button>
        <button type="button" className="go dim whole" onClick={() => { game.title(); }}>Title</button>
      </div>
    </div>
  );
}

/** Lies over whatever is up, because a phone on its side leaves no room for the rock. */
export function Sideways(): ReactElement {
  return (
    <div className="over solid cover" role="alertdialog" aria-modal="true" aria-label="Turn your phone upright">
      <div className="metal sheet"><div className="led center"><Icon name="upright" /><h2>Turn your phone upright</h2><p>The game is paused until you do.</p></div></div>
    </div>
  );
}

export function GraphicsLost({ game }: { readonly game: Game }): ReactElement {
  const back = game.graphics === 'back';
  return (
    <div className="over solid notice" role="alertdialog" aria-modal="true" aria-label="The picture went out">
      <div className="metal sheet">
        <div className="led center" role="status">
          <h2>{back ? 'The picture is back' : 'The picture went out'}</h2>
          <p>{back ? 'The game was paused and saved.' : 'Your phone has taken its graphics back for now. The game is paused and saved.'}</p>
        </div>
        <button type="button" className="go whole" disabled={!back} onClick={() => { game.carryOn(); }}>{back ? 'Carry on' : 'Waiting for the picture'}</button>
        <button type="button" className="go dim whole" onClick={() => { location.reload(); }}>Reload the game</button>
      </div>
    </div>
  );
}
