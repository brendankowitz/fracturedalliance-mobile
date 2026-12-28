import { useCallback, useState, useSyncExternalStore, type PointerEvent, type ReactElement } from 'react';
import type { Point } from '@game/board';
import type { Game } from './Game';
import { ArchiveScreen } from './components/Archive';
import { BeltLobby, BeltOver } from './components/Belt';
import { BlueprintScreen } from './components/Blueprints';
import { CaptainScreen } from './components/Captains';
import { ChoiceScreen } from './components/ChoiceScreen';
import { EndedScreen } from './components/Ended';
import { FinaleScreen, NameScreen } from './components/Ending';
import { HallOver } from './components/Hall';
import { PartingScreen } from './components/Parting';
import { Play } from './components/Play';
import { RecordingScreen } from './components/Recording';
import { RescueOver } from './components/Rescue';
import { SceneOver } from './components/Scene';
import { SettingsScreen } from './components/Settings';
import { FlightOver, GraphicsLost, LostScreen, PlateScreen, Sideways, Title, WordsScreen } from './components/Screens';

/** Where on the picture a finger is. */
function where(event: PointerEvent): Point {
  const box = event.currentTarget.getBoundingClientRect();
  return { x: event.clientX - box.left, y: event.clientY - box.top };
}

/** Whether a finger was lifted over the picture itself. A touch belongs to where it began, even when it ends on a panel. The button that names the next target lies in the middle of the picture, where lines are drawn, so it does not count. */
function onPicture(event: PointerEvent): boolean {
  const under = document.elementFromPoint(event.clientX, event.clientY);
  return event.currentTarget.contains(under) || under?.closest('.other') != null;
}

export function App({ game }: { readonly game: Game }): ReactElement {
  useSyncExternalStore(game.watch, () => game.version);
  const host = useCallback((element: HTMLDivElement | null) => { if (element !== null) game.attach(element); }, [game]);
  const { screen, session } = game, [going, setGoing] = useState(false);
  return (
    // A key held down is one press, and must not answer the question it has just asked.
    <main className={`fa ${game.profile.settings.leftHanded ? 'lefty' : ''} ${game.calm ? 'calm' : 'lively'}`} data-screen={screen}
      onKeyDown={(event) => { if (event.repeat && event.key === 'Enter') event.preventDefault(); }}>
      <div className="canvas" ref={host} data-testid="board"
        onPointerDown={(event) => { game.press(event.pointerId, where(event)); }} onPointerMove={(event) => { game.move(event.pointerId, where(event)); }}
        onPointerUp={(event) => { if (onPicture(event)) game.lift(event.pointerId, where(event)); else game.cancel(event.pointerId, where(event)); }} onPointerCancel={(event) => { game.cancel(event.pointerId, where(event)); }} />
      {screen === 'loading' && <div className="over solid"><div className="loading"><p>Loading</p><div className="goal"><div style={{ width: `${game.loaded * 100}%` }} /></div></div></div>}
      {screen === 'failed' && (
        <div className="over solid" role="alert"><div className="metal sheet">
          <div className="led center"><h2 className="red">The game could not start</h2><p>Check your connection and try again. It also needs a browser with 3D graphics turned on.</p></div>
          <button type="button" className="go whole" disabled={going} onClick={() => { setGoing(true); void game.startAgain().then(setGoing); }}>{going ? 'One moment' : 'Try again'}</button>
        </div></div>
      )}
      {screen === 'words' && <WordsScreen game={game} />}
      {screen === 'title' && <Title game={game} />}
      {screen === 'flight' && <FlightOver game={game} />}
      {(screen === 'opening' || screen === 'scene') && <SceneOver game={game} />}
      {screen === 'guest' && game.rescue !== null && <RescueOver game={game} rescue={game.rescue} />}
      {screen === 'guest' && game.hall !== null && <HallOver game={game} reading={game.hall} />}
      {screen === 'play' && session !== null && <Play game={game} session={session} />}
      {screen === 'plate' && <PlateScreen game={game} />}
      {screen === 'recording' && <RecordingScreen game={game} />}
      {screen === 'parting' && <PartingScreen game={game} />}
      {(screen === 'lost' || screen === 'over') && <LostScreen game={game} />}
      {screen === 'choice' && <ChoiceScreen game={game} />}
      {screen === 'name' && <NameScreen game={game} />}
      {screen === 'ended' && <EndedScreen game={game} />}
      {screen === 'finale' && <FinaleScreen game={game} />}
      {screen === 'captain' && <CaptainScreen game={game} />}
      {screen === 'blueprint' && <BlueprintScreen game={game} />}
      {screen === 'belt' && <BeltLobby game={game} />}
      {screen === 'beltOver' && <BeltOver game={game} />}
      {screen === 'archive' && <ArchiveScreen game={game} />}
      {screen === 'settings' && <SettingsScreen game={game} />}
      {game.graphics !== 'fine' && <GraphicsLost game={game} />}
      {game.sideways && <Sideways />}
    </main>
  );
}
