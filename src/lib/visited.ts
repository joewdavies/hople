import type { GameResult } from '@joewdavies/minigame-kit';
import type { Guess } from '../map/RouteMap';

type End = { name: string; cc: string };
type Ends = { from: End; to: End };

// Places the world map draws as part of their country.
const PART_OF: Record<string, string> = {
  ...{ GF: 'FR', GP: 'FR', MQ: 'FR', RE: 'FR', YT: 'FR' },
  ...{ BQ: 'NL', SJ: 'NO', CC: 'AU', CX: 'AU', TK: 'NZ' },
};

/** How a guess is kept: with its country only if the player landed there. */
export const toRecord = ({ city, inside }: Guess) =>
  inside ? `${city.name}, ${city.cc}` : city.name;

/** The countries of the cities landed in, each once; `routeOf` gives a day's. */
export function visited(
  games: readonly GameResult[],
  routeOf: (day: string) => Ends,
): string[] {
  const codes = games.flatMap(({ date, detail, guesses, result }) => {
    const landed = guesses.flatMap((g) => /, ([A-Z]{2})$/.exec(g)?.[1] ?? []);
    const { from, to } = routeOf(date);
    // Not the route of that day: a game from before the launch.
    if (detail !== `${from.name} → ${to.name}`) return landed;
    return [from.cc, ...landed, ...(result === 'won' ? [to.cc] : [])];
  });
  return [...new Set(codes.map((cc) => PART_OF[cc] ?? cc))];
}
