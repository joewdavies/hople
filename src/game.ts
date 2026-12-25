import {
  createHistoryService,
  daysSince,
  type GameConfig,
} from '@joewdavies/minigame-kit';

export const game: GameConfig = {
  id: 'hople', // prefixes every storage key: never change it after launch
  name: 'Hople',
  firstPuzzle: '2026-12-25', // never change it: it numbers the days
  maxGuesses: 100, // there is no guess limit; the kit needs a number
  url: 'https://joewdavies.github.io/hople',
  repoUrl: 'https://github.com/joewdavies/hople',
  logo: { light: './img/icon.svg', dark: './img/icon-darkmode.svg' },
};

export const history = createHistoryService(game.id, game.name);
/** Samples are kept apart, out of the statistics. */
export const sampleHistory = createHistoryService(
  `${game.id}-sample`,
  game.name,
);

/** Routes to try the game on, from `?sample=1`: the ids of both ends. */
export const SAMPLES = [
  [2253354, 2158177], // Dakar, Melbourne
  [2643743, 2147714], // London, Sydney
  [2267057, 2950159], // Lisbon, Berlin
  [3094802, 2643743], // Krakow, London: the shortest
  [5391959, 993800], // San Francisco, Johannesburg: the longest
  [1735161, 4164138], // Kuala Lumpur, Miami: over the 180° meridian
] as const;

/** The route of a day "YYYY-MM-DD"; after the last one they start again. */
export function routeFor<T>(day: string, routes: readonly T[]): T {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  const n = daysSince(game.firstPuzzle, new Date(y, m - 1, d, 12));
  return routes[((n % routes.length) + routes.length) % routes.length]!;
}

type Ends = { from: { id: number }; to: { id: number } };
/** The route of sample n, or none for a number that is not there. */
export const sampleRoute = <T extends Ends>(n: number, routes: readonly T[]) =>
  routes.find(
    ({ from, to }) =>
      from.id === SAMPLES[n - 1]?.[0] && to.id === SAMPLES[n - 1]?.[1],
  );
