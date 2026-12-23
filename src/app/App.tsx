import { useCallback, useSyncExternalStore, type ReactElement } from 'react';
import type { Game } from './Game';
import { Play } from './components/Play';
import { EndScreen, FlightOver, GraphicsLost, LostScreen, PlateScreen, Sideways, Title } from './components/Screens';

export function App({ game }: { readonly game: Game }): ReactElement {
  useSyncExternalStore(game.watch, () => game.version);
  const host = useCallback((element: HTMLDivElement | null) => { if (element !== null) game.attach(element); }, [game]);
  const { screen, session } = game;
  return (
    <main className="fa" data-screen={screen}>
      <div className="canvas" ref={host} data-testid="board" onPointerDown={(event) => { game.press(event.pointerId); }} onPointerUp={(event) => {
        const box = event.currentTarget.getBoundingClientRect();
        game.lift(event.pointerId, event.clientX - box.left, event.clientY - box.top);
      }} />
      {screen === 'loading' && <div className="over solid"><div className="loading"><p>Loading</p><div className="goal"><div style={{ width: `${game.loaded * 100}%` }} /></div></div></div>}
      {screen === 'failed' && (
        <div className="over solid" role="alert"><div className="metal sheet">
          <div className="led center"><h2 className="red">The game could not start</h2><p>Check your connection and try again. It also needs a browser with 3D graphics turned on.</p></div>
          <button type="button" className="go whole" onClick={() => { void game.start(); }}>Try again</button>
        </div></div>
      )}
      {screen === 'title' && <Title game={game} />}
      {screen === 'flight' && <FlightOver game={game} />}
      {screen === 'play' && session !== null && <Play game={game} session={session} />}
      {screen === 'plate' && <PlateScreen game={game} />}
      {(screen === 'lost' || screen === 'over') && <LostScreen game={game} />}
      {screen === 'end' && <EndScreen game={game} />}
      {game.graphics !== 'fine' && <GraphicsLost game={game} />}
      {game.sideways && <Sideways />}
    </main>
  );
}
