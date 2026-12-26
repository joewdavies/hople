# Decisions

What the brief did not settle.

- **On the line:** inside if the great-circle distance is at most 1.02 x radius.
- **Pipeline:** Node scripts in TypeScript, so that the build and the game share
  one name normaliser (`src/lib/normalize.ts`).
- **Siblings:** kit and Peakle are read from `C:\Users\Lenovo\Documents\github`.
- **Best score (Joe):** the fewest cities of any that can be typed, never beaten. It is 5 on
  every route: the route is 5.15 circles long. `path` is the way over well-known cities;
  where that takes 6, `fewest` holds one of 5 (`pipeline/fewest.ts`).
- **Days:** number 1 is 2026-12-25. The first two routes are of the old six. `?sample=1` to
  `?sample=6` play fixed routes apart from the statistics (Joe), with no dates: a
  link to any day would give it away.
- **Checkpoint 1 (Joe):** the circle is no longer one fixed size. It is the
  route's distance / 5.15, which keeps Lisbon to Berlin at 450 km and gives
  every route a similar number of hops.
- **Checkpoint 1 (Joe):** phones use our own keyboard, as Crossworld does; it
  lives in the kit. A key opens the system keyboard for other scripts.
- **No single-country routes (Joe):** start and destination are in different
  countries (Hong Kong counts as China), and no country holds more than half of
  the best route's typed cities.
- **Easy enough:** every route after the first two can be done with only
  well-known cities (`pipeline/fame.json`), in five or six.
- **Map controls (Joe):** the same as the other games' maps (`GameMap`); the map
  still frames itself on every guess. One finger moves it while playing, as all
  of the page is then in view, and scrolls the page after the round.
- **Score (Joe):** beside "shortest route", not "best" (reads as the player's own
  best) nor "par".
- **City files:** no server. Major cities first, then one static file per first
  three letters (`src/lib/shards.ts`), fetched as typed and committed to git.
- **All languages** for capitals and cities of 500,000 or more; en/es/fr/de and
  the country's own languages for the rest.
- **Not cities:** metropolitan areas and regions that Wikidata calls settlements.

- Help teaches with a practice round (Madrid → Rome) on the real map, not a list of rules (Joe found it tedious).
- **Fame:** Wikipedia page views in en/es/fr/de with equal say, number of languages
  and population (`pipeline/fame.ts`). The best known are taken per continent, as
  these Wikipedias lean towards Europe. The old hand list is now the test's yardstick.
- **Route rules** (`pipeline/generate.ts`, a test each; the shipped year is what the
  tests check): besides the brief's, no step
  of the best route hangs on a single city, 50 days before a city is an end again,
  and at most 30% of starts and destinations in one continent. Nothing over 17,000 km (London to
  Sydney): nearly opposite cities put the wrong side of the world on the map.
- **War zones:** no start, destination or suggested city. Whole countries, from Wikipedia's list of conflicts (2026-12-25),
  including Russia, Israel, Iran, Pakistan and Venezuela. Check again when
  adding routes.
- The map is equidistant and centred on the city the player is in, so the circle is always round; it rolls to the next city during a hop, and to the middle of the route at the end (Joe). `src/map/land.ts` projects the land itself: d3 is too slow for every frame.
- **The route shown at the end (Joe):** there are often thousands of shortest routes, so
  the game shows the one closest to the player's own, over `src/data/known.json`.
- **Suggestions (Joe):** a city 50 times larger comes before a small one of the exact
  name, so that Jakar does not slip in for Jakarta.
- **Countries in the statistics (Joe):** those of the start, the cities landed in, and the destination once won; not what a hop flies over.
