# Plan

## Steps

1. [x] Plan.
2. [ ] Playable version, then **checkpoint 1** (fun? circle 450/600/800?).
3. [ ] City list to full standard, with proofs. Kit work alongside.
4. [ ] Finished game: search, animation, results, stats, share, help, 4 languages, a11y.
5. [ ] 12 sample routes on a contact sheet: **checkpoint 2**.
6. [ ] All routes, fresh Opus review: **checkpoint 3** (launch day).
7. [ ] Launch: `firstPuzzle`, `games.json`, kit `src/games/list.ts`.

## Step 2 tasks

- [ ] A (Sonnet): scaffold from kit template at v0.10.3, CI, Pages, noindex, rules
      logic + tests, basic city input, `?r=450|600|800`.
- [ ] B (Sonnet): `pipeline/` basic city list (GeoNames cities15000), borders, 5 routes.
- [ ] C (Opus): map and hop, miss, win animation.
- [ ] Lead: review, ponytail-review, 360x640 check, deploy, phone link.

## Data contract (step 2)

- `public/data/cities.json`: `[id, name, countryCode, region, lat, lon, population, altNames[]][]`
- `public/data/borders.json`: TopoJSON, Natural Earth German view, object `countries`.
- `src/data/routes.json`: `{ from: City, to: City }[]`, City = `{id,name,cc,lat,lon}`.

## Kit (checked, newest tag v0.10.3; template still pins v0.8.0)

- Use as is: `useDailyRound`, `EndDialog`, `AnswerCard`, `ResultShare`
  (`lines`, `firstLine`), `StatsModal` (`scoreChart`), `MoreDailyGames`, `announce`.
- Likely kit PR (step 3/4): generic place search; `GameMap` without controls
  (only if C's map builds on `GameMap`).

## Next step

Start tasks A and B.
