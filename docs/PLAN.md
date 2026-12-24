# Plan

## Steps

1. [x] Plan.
2. [x] Playable version, deployed. Checkpoint 1: fun; own keyboard and scaled circle added.
3. [ ] City list to full standard, with proofs. Kit work alongside.
4. [ ] Finished game: search, animation, results, stats, share, help, 4 languages, a11y.
5. [ ] 12 sample routes on a contact sheet: **checkpoint 2**.
6. [ ] All routes, fresh Opus review: **checkpoint 3** (launch day).
7. [ ] Launch: `firstPuzzle`, `games.json`, kit `src/games/list.ts`.

## State after checkpoint 1 changes

- Live: https://joewdavies.github.io/hople/ (noindex). CI and deploy green.
- Joe is playtesting. Since: confirm on give up, fixed suggestion strip, no miss toast,
  no single-country routes, famous-city check (see DECISIONS.md).
- Circle = route distance / 5.15. Preview links `?route=1..6`.
- Lisbon to Berlin and London to Sydney are exempt from the newer route checks (only
  Seville or Cordoba first). Decide at step 6 whether the rule holds as is.
- City list is basic: GeoNames cities15000, no parts of cities.
- Map is drawn in `src/map/` on the kit's `GameMap`. Not tried on a real phone.

- Route legend and en/es/fr/de done. Keyboard is also in Statle and Trainle.
- 2026-12-24: Hople added to `games.json` (all games list it). Still `noindex`;
  Joe is posting it on Bluesky. Only 6 routes, city list basic.

## To do later

- Search speed: up to ~70 ms a keystroke at 4x slowdown with typo matching; fix
  with the split city files in step 3.

- Remove `?route` at launch.
- Keep a finished day if the route list changes mid-day.
- Best route draws after a win, wider and under the player's line. Translations.
- Slow connections: a new guess restarts the border download.
- Well-known = population >= 300k; add capitals once the data marks them.
- Landscape phones may need scrolling.

## Next step

Step 3 (city list): started in its own session on 2026-12-24.

## Kit (v0.12.1 pinned)

`useDailyRound`, `EndDialog`, `AnswerCard`, `ResultShare`, `StatsModal`
(`scoreChart`), `MoreDailyGames`, `announce`, `OnScreenKeyboard` are used as is.
