import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { GameProviders } from '@joewdavies/minigame-kit';
import { App } from './App';
import { game } from './game';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <GameProviders config={game}>
      <App />
    </GameProviders>
  </StrictMode>,
);
