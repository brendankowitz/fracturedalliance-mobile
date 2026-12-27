import '@fontsource/chakra-petch/latin-600.css';
import '@fontsource/chakra-petch/latin-700.css';
import { createRoot } from 'react-dom/client';
import { onward, storeFor } from '@progress/address';
import { App } from './app/App';
import { Boundary } from './app/components/Boundary';
import { freshSeed, Game } from './app/Game';
import { offline } from './app/offline';
import './app/app.css';

const root = document.getElementById('root');
if (root === null) throw new Error('The page has no #root');
// Only for whoever knows the address: samples of calls, which are fetched for nobody else.
const samples = new URLSearchParams(location.search).has('glass') ? await import('./app/components/glass/show') : null;
const game = samples?.glassGame(location.search) ?? new Game(storeFor(location.search, freshSeed()));
const stays = onward(location.search);
if (stays !== null) history.replaceState(null, '', stays);
// Everything a phone needs to start without a net is fetched once the title is up. `vite dev` has no worker.
if (import.meta.env.PROD) {
  const quiet = game.watch(() => { if (game.screen === 'title') { quiet(); void offline.start(); } });
}
// Only for whoever knows the address: one flight by itself, before there is a story that leads to it.
if (new URLSearchParams(window.location.search).has('rescue')) void import('./app/story/tale/rescue').then(({ tryRescue }) => { tryRescue(game); }).catch((error: unknown) => { console.error(error); });
createRoot(root).render(<Boundary broke={() => { game.broke(); }} clear={() => { game.clear(); }}><App game={game} /></Boundary>);
