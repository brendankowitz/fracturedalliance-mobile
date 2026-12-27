import { useLayoutEffect, useRef, useState, type ReactElement } from 'react';
import { codeOf } from '@game/code';
import { contractsOf, nextContracts } from '@game/contracts';
import { goalLine, goalOf } from '@game/goal';
import { kindOf } from '@game/quick';
import { contractOf, dayOf, deadlineOf } from '@game/state';
import type { Tale } from '@game/tale';
import { blueprintsFor, canSkipAhead, choicesOf, isParting, LICENCES, mustName, undecided, type Profile } from '@progress/profile';
import { CAPTAINS } from '../../story/captains';
import { ENDINGS } from '../../story/endings';
import type { Game, Outcome } from '../Game';
import { blueprintOf, CONDITIONS, QUIET } from '../names';
import type { Session } from '../Session';
import { plateOf } from '../story';
import { taleWords } from '../story/told';
import { shortOf } from '../story/who';
import { Said } from './Calling';
import { Flaw, Tabs } from './Deck';
import { Icon } from './icons';
import { Leaving, NewVersion, useLeaving } from './Phone';
import { scoreSaid } from './ScenarioBelt';
import { Switches } from './Settings';
import { fromTop, useSheet } from './useSheet';
import { useSure } from './useSure';

/** The plate of the contract that opens the open belt. */
const OPENS_BELT = 2;

function Licences({ left }: { readonly left: number }): ReactElement {
  return <div className="licences" role="img" aria-label={`${left} of ${LICENCES} licences left`}>{Array.from({ length: LICENCES }, (_, n) => <span key={n} className={n < left ? 'amber' : 'gone'}><Icon name="licence" /></span>)}</div>;
}

export function MenuSheet({ game, session }: { readonly game: Game; readonly session: Session }): ReactElement {
  const { asked: sure, ask } = useSure<'again' | 'give up'>(), { state } = session, contract = contractOf(state), quick = state.mode === 'quick', sky = state.condition === null ? QUIET : CONDITIONS[state.condition];
  const { quickBest } = game.profile, { scenario } = state.quick, best = quickBest[kindOf(state)], [side, setSide] = useState<'here' | 'settings'>('here');
  const { captain } = state, held = quick ? state.quick.blueprints : game.profile.blueprints;
  const close = (): void => { session.setMenu(false); }, onKeyDown = useSheet(close);
  return (
    <div className="over" ref={fromTop} role="dialog" aria-modal="true" aria-label="Menu" onKeyDown={onKeyDown}>
      <div className="metal sheet">
        <div className="led center"><h2>{scenario === null ? contract.name : taleWords().TALE_BELTS[scenario].name}</h2>{scenario !== null ? <p>{best === undefined ? 'Your first here.' : `Your best: ${scoreSaid(scenario, best)}.`}</p> : quick ? <p>{codeOf(state.seed)}. {best === undefined ? 'Your first in this shape of belt.' : `Your best: ${best}.`}</p> : <p>{Number.isFinite(deadlineOf(state)) ? `${goalLine(contract.goal)} by day ${deadlineOf(state)}` : goalOf(state).text}.</p>}
          {!quick && <Licences left={game.profile.licences} />}</div>
        <button type="button" className="go whole" autoFocus onClick={close}>Back to the rock</button>
        <Tabs names={{ here: quick ? 'This belt' : 'This charter', settings: 'Settings' }} open={side} choose={setSide} />
        {side === 'settings' ? <div className="side"><Switches game={game} /></div> : (
          <div className="led side about">
            {captain !== null && <><h3>{CAPTAINS[captain].name}</h3><p><span className="green">{CAPTAINS[captain].gift.replace('Odo', shortOf('hollum', state))}</span> <Flaw captain={captain} quick={quick} contract={state.contract} /></p></>}
            {scenario === null && <><h3>{sky.name}</h3><p>{sky.line}</p></>}
            {scenario !== null && <><h3>What is different</h3><p>{taleWords().TALE_BELTS[scenario].differs}</p><p>{taleWords().TALE_BELTS[scenario].tip}</p></>}
            {scenario === null && <h3>{held.length === 0 ? 'No blueprints yet' : held.length === 1 ? 'One blueprint' : `${held.length} blueprints`}</h3>}
            {held.map((id) => { const { name, gain, price } = blueprintOf(id, state.tale); return <p key={id}><b>{name}.</b> {gain} {price !== undefined && <span className="red">{price}</span>}</p>; })}
          </div>
        )}
        <button type="button" className="go dim whole" onClick={() => { game.title(); }}>Save and leave</button>
        <button type="button" className={`go whole ${sure === 'again' ? 'hot' : 'dim'}`} onClick={() => { ask('again', () => { game.restart(); }); }}>
          {sure === 'again' ? 'Go back to day 1?' : quick ? 'Restart this belt' : 'Restart this contract'}<small>{quick ? 'The same belt. This score will not count' : 'The same rock, and no licence lost'}</small>
        </button>
        <button type="button" className={`go whole ${sure === 'give up' ? 'hot' : 'dim'}`} onClick={() => { ask('give up', () => { game.giveUp(); }); }}>{quick ? (sure === 'give up' ? 'End it here? Your score counts' : 'End this belt') : sure === 'give up' ? 'Lose a licence and give up?' : 'Give up this contract'}</button>
      </div>
    </div>
  );
}

/** The contract can no longer be won, and the game says so before the player finds out the slow way. */
export function HopelessSheet({ game, session, why }: { readonly game: Game; readonly session: Session; readonly why: string }): ReactElement {
  const { asked, ask } = useSure<'again'>();
  return (
    <div className="over" role="dialog" aria-modal="true" aria-label="This cannot be won any more">
      <div className="metal sheet">
        <div className="led center"><h2 className="amber">This cannot be won any more</h2><p>{why}</p></div>
        <button type="button" className="go whole" autoFocus onClick={() => { session.playOn(); }}>Play on anyway</button>
        <button type="button" className={`go whole ${asked === null ? 'dim' : 'hot'}`} data-testid="start-again" onClick={() => { ask('again', () => { game.restart(); }); }}>
          {asked === null ? 'Restart this contract' : 'Go back to day 1?'}<small>The same rock, and no licence lost</small>
        </button>
      </div>
    </div>
  );
}

/** One line on what the big button leads to. */
function waiting(profile: Profile): { readonly line: string; readonly button: string } {
  const { tale, contract, run, licences, ending, ended } = profile, { goal, deadline } = contractsOf(tale)[contract];
  if (licences <= 0) return { line: 'Your charter is over. There is always another.', button: 'See how it ended' };
  if (run !== null) return { line: `${goalOf(run).text}, day ${dayOf(run)}.`, button: 'Carry on' };
  if (ending !== null) return { line: `${ENDINGS[ending].name}: that is how it ended.`, button: 'See it again' };
  // The title does without the words of the new story.
  if (ended !== null) return { line: 'This charter has come to its end.', button: 'See it again' };
  if (undecided(profile) !== null) return { line: 'Your miners have found a recording.', button: 'Listen to it' };
  if (isParting(profile)) return { line: 'Somebody is on the line.', button: 'Answer' };
  if (blueprintsFor(profile).length > 0) return { line: 'A blueprint is waiting to be chosen.', button: 'Choose it' };
  if (mustName(profile)) return { line: 'Six plates are on the table. Somebody can be named.', button: 'Sit down' };
  if (choicesOf(profile).length > 0) return { line: 'Two contracts are waiting. You can take one.', button: 'Choose' };
  return { line: `${goalLine(goal)} by day ${deadline}.`, button: 'Start' };
}

export function Title({ game }: { readonly game: Game }): ReactElement {
  const { profile } = game, { line, button } = waiting(profile), fork = choicesOf(profile).length > 0, open = profile.plates.includes(OPENS_BELT) || profile.taleBest[OPENS_BELT] !== undefined, leaving = useLeaving();
  const name = useRef<HTMLHeadingElement>(null), foot = useRef<HTMLDivElement>(null);
  // The show plays between the name of the game and the panel.
  useLayoutEffect(() => {
    const fit = (): void => { game.leave(name.current?.getBoundingClientRect().bottom ?? 0, foot.current?.offsetHeight ?? 0); }, watcher = new ResizeObserver(fit);
    for (const { current } of [name, foot]) if (current !== null) watcher.observe(current);
    fit();
    return () => { watcher.disconnect(); game.leave(0, 0); };
  }, [game]);
  return (
    <>
      <div className="title" inert={leaving}>
        <h1 ref={name}><span>Asteroid</span>Alliance</h1>
        <div className="spacer" />
        <NewVersion />
        <div ref={foot} className="metal sheet foot">
          <div className="led center"><p className="amber">{fork ? `Contract ${Number.parseInt(profile.contract) + 1}` : `Contract ${Number.parseInt(profile.contract)}: ${contractsOf(profile.tale)[profile.contract].name}`}</p><p>{line}</p><Licences left={profile.licences} /></div>
          <button type="button" className="go whole" data-testid="start" onClick={() => { game.play(); }}>{button}</button>
          {!game.kept && <p className="aside">Your save is from a newer version of the game. It is safe, but nothing you do here will be kept. Close it everywhere and open it again to get the new version.</p>}
          <nav className="nav">
            <button type="button" className="key" disabled={!open} onClick={() => { game.offerBelt(); }}><Icon name={open ? 'scan' : 'locked'} />Open belt</button>
            <button type="button" className="key" onClick={() => { game.offerCharter(); }}><Icon name="licence" />Charter</button>
            <button type="button" className="key" onClick={() => { game.archive(); }}><Icon name="archive" />Archive</button>
            <button type="button" className="key" onClick={() => { game.settings(); }}><Icon name="settings" />Settings</button>
          </nav>
          {!open && <p className="hint">Win contract 2 to open the belt.</p>}
        </div>
      </div>
      {leaving && <Leaving />}
    </>
  );
}

export function FlightOver({ game }: { readonly game: Game }): ReactElement | null {
  const { voyage } = game;
  if (voyage === null) return null;
  const { contract, place, said, beacons, steered } = voyage, lit = beacons.filter(Boolean).length;
  const across = (event: { clientX: number; currentTarget: HTMLElement }): void => {
    const box = event.currentTarget.getBoundingClientRect();
    game.steer(((event.clientX - box.left) / box.width) * 2 - 1);
  };
  return (
    <div className="flight" data-testid="flight" onPointerDown={across} onPointerMove={(e) => { if (e.buttons > 0 || e.pointerType === 'touch') across(e); }}>
      <div className="led bound">
        <div><p className="amber">Contract {contract}</p><h2>{place}</h2></div>
        <div className="beacons" role="img" aria-label={`Beacons lit: ${lit} of 3`}>{[0, 1, 2].map((n) => <i key={n} className={beacons[n] === undefined ? '' : beacons[n] ? 'lit' : 'missed'} />)}</div>
        <p role="status">{said}</p>
      </div>
      <div className="spacer" />
      {!steered && <p className="aside">Drag to steer through the beacons</p>}
      <button type="button" className="go dim" data-testid="skip" onClick={() => { game.landed(); }}>Skip</button>
    </div>
  );
}

export function PlateScreen({ game }: { readonly game: Game }): ReactElement | null {
  const { outcome, profile: { tale, truth, best, taleBest } } = game;
  if (outcome === null) return null;
  const { contract } = outcome, brings = nextContracts(contract, tale).length > 0 ? tale?.brings ?? 0 : 0, plate = tale === null ? plateOf(contract, truth) : null, shipped = contractsOf(tale)[contract].goal.kind === 'ship';
  return (
    <div className="over solid" ref={fromTop}>
      <div className="metal sheet">
        <div className="led center"><p className="green">Contract complete</p><h2>{shipped ? `${outcome.goal.done} crates` : outcome.goal.text}, day {outcome.day}</h2><p>Best: day {(tale === null ? best : taleBest)[contract] ?? outcome.day}</p>{brings > 0 && <p>You bring {brings} with you.</p>}</div>
        {plate !== null && <>
          <article className="plate">
            <h2>{plate.title}</h2><p className="faint">Your miners found this.</p>
            {plate.lines.map((line) => <p key={line}>{line}</p>)}
          </article>
          <p className="aside">{plate.after}</p>
        </>}
        {outcome.said !== null && <Said talk={outcome.said} at={{ tale, contract }} />}
        <button type="button" className="go whole stays" data-testid="onward" autoFocus onClick={() => { game.play(); }}>{undecided(game.profile) === null ? 'Next contract' : 'See what they found'}</button>
      </div>
    </div>
  );
}

/** The words of a goal that say what to do, and not how much of it was done. */
const TO_DO = /^(Ask|Bring|Destroy|Fly|Get|Reach|Read) /;
/** How far it got, as a reason to have another go. */
function howClose({ goal, reason, contract, day: now }: Outcome, tale: Tale | null): string {
  // Time is up in the first moment after the last day.
  const day = reason === 'late' ? now - 1 : now, { kind } = contractsOf(tale)[contract].goal, { text } = goal, left = goal.of - goal.done, small = text.charAt(0).toLowerCase() + text.slice(1);
  if (TO_DO.test(text)) return `Day ${day}. Still to do: ${small}.`;
  if (/^(At|On) /.test(text)) return `Day ${day}, ${small}.`;
  // What was still to come does not come any more.
  if (text.startsWith('The court sees us')) return `Day ${day}. ${text.replace('sees us', 'would have seen us')}.`;
  // What only counts, with a colon or a comma in it, would not go on from an "and".
  if (/^(Best|Guards|Posts|Trust \d)/.test(text)) return `Day ${day}. ${text}.`;
  // Nor would the walls of a command that are still left.
  if (reason === 'command' && text.includes(' command: ')) return `Day ${day}. ${text}.`;
  if (reason === 'command') return `Day ${day}, and ${/^(Odo|Wren)/.test(text) ? text : small}.`;
  return kind === 'ship' && left <= goal.of / 4 ? `Only ${left} ${left === 1 ? 'crate' : 'crates'} short. So close.` : `${text}.`;
}

export function LostScreen({ game }: { readonly game: Game }): ReactElement {
  const { outcome, profile } = game, { tale } = profile, over = profile.licences <= 0, talk = outcome?.said ?? null;
  const known = tale === null ? profile.plates.length : 0;
  return (
    <div className="over solid" ref={fromTop}>
      <div className="metal sheet">
        <div className="led center"><h2 className="red">{over ? 'Your charter is over' : 'Contract lost'}</h2>{outcome !== null && <p>{howClose(outcome, tale)}</p>}{typeof outcome?.why === 'string' && <p data-testid="why">{outcome.why}</p>}<Licences left={profile.licences} /></div>
        {talk !== null && <Said talk={talk} at={{ tale, contract: outcome?.contract ?? profile.contract }} />}
        <p className="aside">
          {!over ? 'The next rock has its ore in different places. Your blueprints come with you.'
            : `You keep ${known === 0 ? 'all you have learned' : known === 1 ? 'your plate' : `your ${known} plates`}. The next charter has other captains${tale === null ? ', other rocks and a new story' : ' and other rocks'}.${canSkipAhead(profile) ? ' It may even start at contract 3, with two blueprints.' : ''}`}
        </p>
        <button type="button" className="go whole" data-testid="again" autoFocus onClick={() => { if (over) game.offerCharter(); else game.play(); }}>{over ? 'Choose a new captain' : 'Try again'}</button>
        <button type="button" className="go dim whole" onClick={() => { game.title(); }}>Title</button>
      </div>
    </div>
  );
}

/** While the words of the new story are fetched. Mostly they are here before anybody could read this, so it comes late. */
export function WordsScreen({ game }: { readonly game: Game }): ReactElement {
  const [again, setAgain] = useState(false), [going, setGoing] = useState(false), { wordless } = game;
  const retry = (): void => {
    // What fails twice may be the release that is kept.
    if (again || wordless === 'silent') { setGoing(true); game.leaveForNewest(); } else { setAgain(true); void game.fetchWords(); }
  };
  return (
    <div className={`over solid ${wordless === null ? 'late' : ''}`} role={wordless === null ? 'status' : 'alert'}>
      <div className="metal sheet">
        <div className="led center">{wordless === null ? <><h2>Fetching the story</h2><p>This can take a moment.</p></> : <><h2 className="red">The story did not come</h2><p>Check your connection and try again. Your save is as you left it.</p></>}</div>
        {wordless !== null && <button type="button" className="go whole" data-testid="words-again" disabled={going} onClick={retry}>{going ? 'One moment' : 'Try again'}</button>}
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
