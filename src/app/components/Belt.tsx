/** Before and after a round of the open belt. */
import { useEffect, useState, type ReactElement } from 'react';
import { beltOfDay, codeOf, seedOf } from '@game/code';
import { MISSES, setupOf } from '@game/quick';
import type { Scenario } from '@game/rules';
import type { ShapeId } from '@game/shapes';
import { scenariosFor } from '@progress/profile';
import type { GameState } from '@game/state';
import { urlOf } from '@render/pictures';
import { CAPTAINS } from '../../story/captains';
import { freshSeed, type BeltOutcome, type Game } from '../Game';
import { CONDITIONS, LAYOUTS, QUIET, SHAPES, stoodUpTo } from '../names';
import { taleWords } from '../story/told';
import { CodeEntry } from './CodeEntry';
import { Figure } from './Figure';
import { Deck, Flaw, Tabs } from './Deck';
import { Concord, ScenarioLobby, ScenarioOver } from './ScenarioBelt';
import { useSure } from './useSure';

/** The belt from far above. Ours is the green one. */
function Chart({ shape }: { readonly shape: ShapeId }): ReactElement {
  return (
    <div className="chart" aria-hidden="true">
      {LAYOUTS[shape].map(([x, y, size], n) => (
        <img key={`${x} ${y}`} src={urlOf(n === 0 ? 'map-anvil' : shape === 'core' && n === 1 ? 'map-core' : shape === 'wrecks' && n % 3 === 1 ? 'map-wreck' : `map-rock-${(n % 6) + 1}`)} alt="" className={n === 0 ? 'ours' : ''}
          style={{ left: `${x}%`, top: `${y}%`, width: `${size * 2.4}%` }} />
      ))}
    </div>
  );
}

/** Which belt it is to be. There is nothing to choose until an ending of the new story has been seen. */
function Kinds({ game }: { readonly game: Game }): ReactElement | null {
  const after = scenariosFor(game.profile);
  if (after.length === 0) return null;
  const { TALE_BELTS } = taleWords(), names = Object.fromEntries([['any', 'Any belt'], ...after.map((scenario) => [scenario, TALE_BELTS[scenario].name])]) as Record<Scenario | 'any', string>;
  return <Tabs names={names} open={game.scenario ?? 'any'} choose={(kind) => { game.offerScenario(kind === 'any' ? null : kind); }} />;
}

export function BeltLobby({ game }: { readonly game: Game }): ReactElement {
  const { scenario } = game;
  if (scenario === null) return <AnyBelt game={game} />;
  return (
    <Deck game={game} label="Open belt" hero={<Concord scenario={scenario} />}>
      <Kinds game={game} />
      <ScenarioLobby key={scenario} game={game} scenario={scenario} />
      <button type="button" className="go dim whole" onClick={() => { game.title(); }}>Back</button>
    </Deck>
  );
}
function AnyBelt({ game }: { readonly game: Game }): ReactElement {
  const { offer, profile, today } = game, { captain, shape, condition } = setupOf(offer), { quickRun, quickBest, quickDay } = profile, [typing, setTyping] = useState(false), { asked, ask } = useSure<number>();
  const who = CAPTAINS[captain], sky = condition === null ? QUIET : CONDITIONS[condition], best = quickBest[shape], daily = beltOfDay(today), isDaily = offer === daily;
  const done = quickDay?.day === today ? quickDay.best : null, left = quickRun?.seed === offer && quickRun.quick.scenario === null ? quickRun.quick.filled : null, sure = asked === offer;
  const start = (): void => { if (quickRun === null) game.startBelt(); else ask(offer, () => { game.startBelt(); }); };
  return (
    <Deck game={game} label="Open belt" hero={
      <>
        <Chart shape={shape} />
        <div className="room"><div key={captain} className="bust small"><Figure who={captain} /></div></div>
        <div className="plaque led"><p className="amber">{isDaily ? 'Belt of the day' : 'Belt code'}</p><h2>{codeOf(offer)}</h2></div>
      </>
    }>
      {typing ? <CodeEntry read={seedOf} use={(seed) => { game.offerBelt(seed); setTyping(false); }} close={() => { setTyping(false); }} /> : (
        <>
          <Kinds game={game} />
          <div className="led about">
            <h2>{SHAPES[shape].name}{best !== undefined && <span className="amber">Best {best}</span>}</h2><p>{SHAPES[shape].line}</p>
            <h3>{who.name}</h3><p><span className="green">{who.gift}</span> <Flaw captain={captain} quick /></p>
            <h3>{sky.name}</h3><p>{sky.line}</p>
          </div>
          {Object.keys(quickBest).length === 0 && <p className="aside">Fill every hauler. Each one wants more, and three that leave short end it.</p>}
          {left === null
            ? <button type="button" className={`go whole ${sure ? 'hot' : ''}`} data-testid="belt-start" onClick={start}>{sure ? 'Throw the other belt away?' : 'Start'}{quickRun !== null && <small>{sure ? quickRun.quick.scenario !== null ? `${taleWords().TALE_BELTS[quickRun.quick.scenario].name} ends here` : `${codeOf(quickRun.seed) ?? 'It'} ends here, ${quickRun.quick.filled} filled` : 'You have another belt half played'}</small>}</button>
            : <button type="button" className="go whole" data-testid="belt-on" onClick={() => { game.carryOnBelt(); }}>Carry on<small>{left} filled so far</small></button>}
          <div className="actions">
            {isDaily ? null : <button type="button" className="go dim" onClick={() => { game.offerBelt(daily); }}>Today&apos;s<small>{done === null ? 'Same for all' : `You: ${done}`}</small></button>}
            <button type="button" className="go dim" onClick={() => { game.offerBelt(freshSeed()); }}>{isDaily ? 'Any belt' : 'Deal again'}</button>
            <button type="button" className="go dim" onClick={() => { setTyping(true); }}>Type a code</button>
          </div>
          <button type="button" className="go dim whole" onClick={() => { game.title(); }}>Back</button>
        </>
      )}
    </Deck>
  );
}

/** Why it is over. */
function whyOver({ quick, rocks: [anvil] }: GameState): string {
  if (quick.missed >= MISSES) return `Hauler ${quick.hauler - 1} left short, and that made three.`;
  return anvil.buildings.some(({ kind }) => kind === 'command') ? 'You closed this belt yourself.' : 'Raiders destroyed the command building.';
}

type Shared = 'making' | 'ready' | 'failed';
export function BeltOver({ game }: { readonly game: Game }): ReactElement | null {
  const { belt } = game, scenario = belt?.state.quick.scenario ?? null;
  return belt === null ? null : scenario === null ? <AnyOver game={game} belt={belt} /> : <ScenarioOver game={game} state={belt.state} scenario={scenario} before={belt.best} />;
}
function AnyOver({ game, belt }: { readonly game: Game; readonly belt: BeltOutcome }): ReactElement {
  const [picture, setPicture] = useState<{ readonly file: File; readonly url: string } | null>(null), [status, setStatus] = useState<Shared>('making'), [tries, setTries] = useState(0);
  useEffect(() => {
    const { now, over } = belt.state.crisis;
    let url: string | null = null, gone = false;
    // It is a part of the renderer, which is here by now, so no file of the game has to come for it.
    import('@render/Stage').then(({ postcard }) => postcard(belt.state, { captain: belt.state.captain ?? 'union', shape: SHAPES[belt.state.quick.shape].name, day: belt.day, held: now !== null && over === 'held' ? stoodUpTo(now) : null })).then((file) => {
      if (gone) return;
      url = URL.createObjectURL(file);
      setPicture({ file, url });
      setStatus('ready');
    }, () => { if (!gone) setStatus('failed'); });
    return () => { gone = true; if (url !== null) URL.revokeObjectURL(url); };
  }, [belt, tries]);
  const { quick, seed, crisis } = belt.state, record = quick.filled > belt.best, code = codeOf(seed), gap = belt.best - quick.filled;
  const share = async (): Promise<void> => {
    if (picture === null) return;
    const data = { files: [picture.file], text: `I filled ${quick.filled} haulers in ${code ?? 'the belt'}. Your turn.` };
    try {
      if (typeof navigator.canShare === 'function' && navigator.canShare(data)) { await navigator.share(data); return; }
    } catch (error) {
      // Closing the share sheet is an answer too. Anything else falls through to the download.
      if (error instanceof DOMException && error.name === 'AbortError') return;
    }
    const link = document.createElement('a');
    link.href = picture.url;
    link.download = picture.file.name;
    link.click();
  };
  return (
    <Deck game={game} label="The belt is closed" hero={picture === null ? <p className="waiting">{status === 'failed' ? 'The picture would not come out.' : 'Taking a picture...'}</p> : <img className="postcard" src={picture.url} alt={`${quick.filled} haulers filled in ${code ?? 'this belt'}`} />}>
      <div className="led center">
        <h2 className={record ? 'green' : ''}>{record ? `A new best: ${quick.filled}` : `${quick.filled} ${quick.filled === 1 ? 'hauler' : 'haulers'} filled`}</h2>
        <p className="blue">{whyOver(belt.state)}</p>
        {crisis.now !== null && crisis.over === 'held' && <p className="green">{stoodUpTo(crisis.now)}</p>}
        <p>{record ? 'Head office has rung the small bell.' : quick.filled === 0 ? 'The first one is the hard one. Mines, then people, then more mines.' : gap === 0 ? `That equals your best in ${SHAPES[quick.shape].name.replace('The', 'the')}.` : `${gap} short of your best in ${SHAPES[quick.shape].name.replace('The', 'the')}.${gap <= 2 ? ' So close.' : ''}`}</p>
      </div>
      {status === 'failed'
        ? <button type="button" className="go whole" data-testid="picture-again" onClick={() => { setStatus('making'); setTries(tries + 1); }}>Try the picture again</button>
        : <button type="button" className="go whole" data-testid="share" disabled={picture === null} onClick={() => { void share(); }}>Share the picture</button>}
      <div className="actions">
        <button type="button" className="go dim" onClick={() => { game.offerBelt(seed); }}>Same belt</button>
        <button type="button" className="go dim" data-testid="another" onClick={() => { game.offerBelt(freshSeed()); }}>Another belt</button>
        <button type="button" className="go dim" onClick={() => { game.title(); }}>Title</button>
      </div>
    </Deck>
  );
}
