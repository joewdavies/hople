import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { GameProviders } from '@joewdavies/minigame-kit';
import { App } from './App';
import { game } from './game';
import { translations } from './i18n';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <GameProviders config={game} translations={translations}>
      <App />
    </GameProviders>
  </StrictMode>,
);
