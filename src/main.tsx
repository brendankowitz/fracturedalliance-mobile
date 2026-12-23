import '@fontsource/chakra-petch/latin-600.css';
import '@fontsource/chakra-petch/latin-700.css';
import { createRoot } from 'react-dom/client';
import { browserStore } from '@progress/profile';
import { App } from './app/App';
import { Boundary } from './app/components/Boundary';
import { Game } from './app/Game';
import './app/app.css';

const root = document.getElementById('root');
if (root === null) throw new Error('The page has no #root');
const game = new Game(browserStore);
createRoot(root).render(<Boundary broke={() => { game.hold(); }} clear={() => { game.clear(); }}><App game={game} /></Boundary>);
