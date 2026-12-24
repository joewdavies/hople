import {
  createHistoryService,
  daysSince,
  type GameConfig,
} from '@joewdavies/minigame-kit';

export const game: GameConfig = {
  id: 'hople', // prefixes every storage key: never change it after launch
  name: 'Hople',
  firstPuzzle: '2027-01-01', // preview; set at launch
  maxGuesses: 100, // there is no guess limit; the kit needs a number
  url: 'https://joewdavies.github.io/hople',
  repoUrl: 'https://github.com/joewdavies/hople',
  logo: { light: './img/icon.svg', dark: './img/icon-darkmode.svg' },
};

export const history = createHistoryService(game.id, game.name);

/** The route of a day "YYYY-MM-DD", cycling, also before the first puzzle. */
export function routeFor<T>(day: string, routes: readonly T[]): T {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  const n = daysSince(game.firstPuzzle, new Date(y, m - 1, d, 12));
  return routes[((n % routes.length) + routes.length) % routes.length]!;
}
