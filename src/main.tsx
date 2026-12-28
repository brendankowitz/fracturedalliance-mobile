import '@fontsource/chakra-petch/latin-600.css';
import '@fontsource/chakra-petch/latin-700.css';
import { createRoot } from 'react-dom/client';
import { onward, storeFor } from '@progress/address';
import { App } from './app/App';
import { Boundary } from './app/components/Boundary';
import { freshSeed, Game } from './app/Game';
import { offline } from './app/offline';
import { sceneIn, sceneStore } from './app/scenes';
import './app/app.css';

const root = document.getElementById('root');
if (root === null) throw new Error('The page has no #root');
// Only for whoever knows the address: samples of calls, a trial that is no part of the game, or one scene of the story by itself. The last two keep nothing.
const asked = new URLSearchParams(window.location.search), trial = asked.get('join'), scene = sceneIn(location.search);
if (asked.has('glass')) void import('./app/components/glass/show').then(({ glassGame }) => { begin(root, glassGame(location.search) ?? newGame()); });
else if (trial !== null) void import('./app/join/place').then(({ trialStore }) => trialStore(trial)).then((store) => { begin(root, new Game(store)); });
else if (scene !== null) begin(root, new Game(sceneStore(location.search)));
else begin(root, newGame());

function newGame(): Game { return new Game(storeFor(location.search, freshSeed())); }
function begin(host: HTMLElement, game: Game): void {
  const stays = onward(location.search);
  if (stays !== null) history.replaceState(null, '', stays);
  // Everything a phone needs to start without a net is fetched once the title is up. `vite dev` has no worker.
  if (import.meta.env.PROD) {
    const quiet = game.watch(() => { if (game.screen === 'title') { quiet(); void offline.start(); } });
  }
  if (trial !== null) { const quiet = game.watch(() => { if (game.screen === 'title') { quiet(); game.play(); } }); }
  if (scene !== null) { const quiet = game.watch(() => { if (game.screen === 'title') { quiet(); game.show(scene, () => { game.title(); }); } }); }
  // And one flight by itself, before there is a story that leads to it.
  if (asked.has('rescue')) void import('./app/story/tale/rescue').then(({ tryRescue }) => tryRescue(game)).catch((error: unknown) => { console.error(error); });
  createRoot(host).render(<Boundary broke={() => { game.broke(); }} clear={() => { game.clear(); }}><App game={game} /></Boundary>);
}
