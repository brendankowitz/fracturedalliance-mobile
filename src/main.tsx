import '@fontsource/chakra-petch/latin-600.css';
import '@fontsource/chakra-petch/latin-700.css';
import { createRoot } from 'react-dom/client';
import { storeFor } from '@progress/address';
import { App } from './app/App';
import { Boundary } from './app/components/Boundary';
import { freshSeed, Game } from './app/Game';
import { offline } from './app/offline';
import './app/app.css';

const root = document.getElementById('root');
if (root === null) throw new Error('The page has no #root');
const game = new Game(storeFor(location.search, freshSeed()));
// Loading the page again goes on with what was begun, and does not begin it again.
if (location.search.startsWith('?tale=')) history.replaceState(null, '', '?tale');
// Everything a phone needs to start without a net is fetched once the title is up. `vite dev` has no worker.
if (import.meta.env.PROD) {
  const quiet = game.watch(() => { if (game.screen === 'title') { quiet(); void offline.start(); } });
}
createRoot(root).render(<Boundary broke={() => { game.broke(); }} clear={() => { game.clear(); }}><App game={game} /></Boundary>);
