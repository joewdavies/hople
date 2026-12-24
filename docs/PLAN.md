# Plan

## Steps

1. [x] Plan.
2. [x] Playable version, deployed. Checkpoint 1 done: fun; wants own keyboard and a scaled circle (in progress).
3. [ ] City list to full standard, with proofs. Kit work alongside.
4. [ ] Finished game: search, animation, results, stats, share, help, 4 languages, a11y.
5. [ ] 12 sample routes on a contact sheet: **checkpoint 2**.
6. [ ] All routes, fresh Opus review: **checkpoint 3** (launch day).
7. [ ] Launch: `firstPuzzle`, `games.json`, kit `src/games/list.ts`.

## State after step 2

- Live: https://joewdavies.github.io/hople/ (noindex). CI and deploy green.
- Preview links: `?route=1..5&r=450|600|800` (own saved round each).
- Best typed counts per route at 450/600/800: 6/4/3, 6/4/3, 4/3/2, 4/3/2, 4/3/2.
- City list is basic: GeoNames cities15000, no parts of cities (no Brooklyn).
- Map is its own canvas in `src/map/`, not `GameMap`: no kit change needed for it.
- Map speed under 4x CPU slowdown: hop 19 ms a frame, far miss 40 ms. Not tried on a real phone.

## To do later

- Remove `?route` and `?r` at launch (`shortcut:` comments).
- Keep a finished day if the route list changes mid-day.
- "Show best route" switch on the result after a win.
- Translations; kit PR for place search.
- Slow connections: a new guess restarts the border download.
- Well-known = population >= 300k in the game; add capitals once the data marks them.
- Route 3 (Casablanca to Tunis) crosses the closed Morocco-Algeria border.

## Next step

After Joe's answer: set the circle size, then start step 3 in a new session.

## Kit (newest tag v0.10.3, pinned)

`useDailyRound`, `EndDialog`, `AnswerCard`, `ResultShare`, `StatsModal`
(`scoreChart`), `MoreDailyGames`, `announce` are used as is.
