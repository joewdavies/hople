# Agent notes

Hople: a daily geography game. Get from one city to another by naming cities
inside a circle. Published at https://joewdavies.github.io/hople.
State, decisions and next step: `docs/PLAN.md`. Also `DECISIONS.md`.

## Rules of the game (fixed)

- One route a day, same for all. No modes, settings or hints.
- The circle scales with the route (distance from start to destination / 5.15;
  Joe, checkpoint 1). Never show kilometres while playing.
- Only a valid city costs a guess, including one outside the circle (marker
  stays) and going back. Typos, unknown names, the current city and loading
  errors cost nothing.
- Destination inside the circle: the marker hops there by itself and you win.
- No guess limit. A quiet "Give up" shows a good route: a loss.
- Score = valid cities typed, beside the best known score.
- Map: country borders; the only names are start, destination and typed cities.
  The map frames itself; it also has the kit's map controls (Joe). Phones first
  (360x640 with keyboard open).
- A city that looks on the line is inside. Picture and rule use the same
  great-circle distance.

## Code rules

- The kit (`@joewdavies/minigame-kit`, pinned tag) owns everything around the
  game. Its `DESIGN.md` is the standard. Anything shareable is changed in the
  kit, optional and defaulting to today's behaviour, never copied here.
- Colours and durations come from tokens (`minigame-check src`).
- Never edit or upgrade Statle, Trainle, Peakle or Crossworld.
- Ponytail full mode, but never cut city coverage, tests or accessibility.
- Never load city data into a model's context.
- Public and indexed, listed in `games.json` (Joe, 2026-12-25).

## Git

- Commit and push straight to `main`; keep it working. No AI attribution
  anywhere. Delete merged branches and worktrees at once.
- Before pushing run what CI runs: `npm run lint && npm run typecheck && npm test && npm run build && npm run test:e2e`.
