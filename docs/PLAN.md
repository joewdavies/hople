# Plan

## Steps

1. [x] Plan.
2. [x] Playable version, deployed. Checkpoint 1: fun; own keyboard and scaled circle added.
3. [x] City list to full standard, with proofs (`pipeline/report.md`).
4. [ ] Finished game: search, animation, results, stats, share, help, 4 languages, a11y.
5. [x] 12 sample routes on a contact sheet. **Checkpoint 2**: Joe left
   it to our advice: this kind of route, a little easier.
6. [ ] All routes, fresh Opus review: **checkpoint 3** (launch day).
7. [ ] Launch: `firstPuzzle`, `games.json`, kit `src/games/list.ts`.

## State after checkpoint 1 changes

- Live: https://joewdavies.github.io/hople/, indexed since 2026-12-25 (Joe).
- Joe is playtesting. Since: confirm on give up, fixed suggestion strip, no miss toast,
  no single-country routes, famous-city check (see DECISIONS.md).
- Circle = route distance / 5.15. Preview links `?route=1..6`.
- Lisbon to Berlin and London to Sydney are exempt from the newer route checks (only
  Seville or Cordoba first). Decide at step 6 whether the rule holds as is.
- City list: about 261,000 places (GeoNames cities500 and alternate names,
  Wikidata, Natural Earth), in `public/data/cities/`: `core.json` at once, the
  rest a file per first letters. Rebuild: `cd pipeline && npm run cities`, then
  `node routes.ts` and `node proof.ts`. Corrections: `pipeline/overrides.yaml`.
- Map is drawn in `src/map/` on the kit's `GameMap`. Not tried on a real phone.

- Route legend and en/es/fr/de done. Keyboard is also in Statle and Trainle.
- 2026-12-24: Hople added to `games.json` (all games list it). `noindex` removed 2026-12-25;
  Joe is posting it on Bluesky. Only 6 routes.

## To do later

- A typo that adds a missing letter among the first three finds only major
  cities. `p-san.json` is large (260 kB gzipped).
- Well-known cities for the best route now include parts of big cities.

- Remove `?route` at launch.
- Keep a finished day if the route list changes mid-day.
- Best route draws after a win, wider and under the player's line. Translations.
- Slow connections: a new guess restarts the border download.
- Well-known = population >= 300k; add capitals once the data marks them.
- Landscape phones may need scrolling.

## Next step

Step 6 (`cd pipeline && npm run sheet` draws the first 12 into `cache/sheet-*.png`):

- `schedule(candidates().good, days)` in `pipeline/generate.ts` makes the full set:
  597 days are possible at a 60-day gap. What limits it is choice: two thirds of
  the pairs have a step with fewer than three ways on. Asking for three cities on
  the best route at every step instead of two leaves only 60
  days, so routes with two come last: 16 in the first year.
- Every route needs 5 or 6 cities (the circle is distance / 5.15).
- `src/data/routes.json` is still the old six. The game measures its shortest route
  by population (300,000 or more); give it the fame list, or some figures are one off.
- The fame list calls Dubai "Dubai City", as the city list does.

## Kit (v0.12.1 pinned)

`useDailyRound`, `EndDialog`, `AnswerCard`, `ResultShare`, `StatsModal`
(`scoreChart`), `MoreDailyGames`, `announce`, `OnScreenKeyboard` are used as is.
