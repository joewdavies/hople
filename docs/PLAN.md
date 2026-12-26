# Plan

## Steps

1. [x] Plan.
2. [x] Playable version, deployed. Checkpoint 1: fun; own keyboard and scaled circle added.
3. [x] City list to full standard, with proofs (`pipeline/report.md`).
4. [ ] Finished game: search, animation, results, stats, share, help, 4 languages, a11y.
5. [x] 12 sample routes on a contact sheet. **Checkpoint 2**: Joe left
   it to our advice: this kind of route, a little easier.
6. [x] A year of routes, reviewed by Opus (Joe left checkpoint 3 to us).
7. [ ] Launch: `firstPuzzle` and `games.json` done; check kit `src/games/list.ts`.

## State after checkpoint 1 changes

- Live: https://joewdavies.github.io/hople/, indexed since 2026-12-25 (Joe).
- Joe is playtesting. Since: confirm on give up, fixed suggestion strip, no miss toast,
  no single-country routes, famous-city check (see DECISIONS.md).
- Circle = route distance / 5.15.
- Routes: 367 days, 2026-12-25 to 2027-12-26, then they start again.
- City list: about 261,000 places (GeoNames cities500 and alternate names,
  Wikidata, Natural Earth), in `public/data/cities/`: `core.json` at once, the
  rest a file per first letters. Rebuild: `cd pipeline && npm run cities`, then
  `node routes.ts`, `node fewest.ts` and `node proof.ts`. Corrections: `pipeline/overrides.yaml`.
- Map is drawn in `src/map/` on the kit's `GameMap`. Not tried on a real phone.

- Route legend and en/es/fr/de done. Keyboard is also in Statle and Trainle.
- 2026-12-24: Hople added to `games.json` (all games list it). `noindex` removed 2026-12-25;
  Joe is posting it on Bluesky.

## To do later

- A typo that adds a missing letter among the first three finds only major
  cities. `p-san.json` is large (260 kB gzipped).

- Best route draws after a win, wider and under the player's line. Translations.
- Slow connections: a new guess restarts the border download.
- Landscape phones may need scrolling.

## Next step

Step 4: what is left of the finished game. After 2027-12-26 the routes start again.
To add days, raise `DAYS` in `pipeline/routes.ts` run it, then `node fewest.ts` and
`npm run cities`: days that are there never change. Only about 13 more fit without repeating a pair, so by then loosen a rule or
let it repeat. `cd pipeline && node sheet.ts 27` draws 12 days from day 27.

## Kit (v0.12.1 pinned)

`useDailyRound`, `EndDialog`, `AnswerCard`, `ResultShare`, `StatsModal`
(`scoreChart`), `MoreDailyGames`, `announce`, `OnScreenKeyboard` are used as is.
