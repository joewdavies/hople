# Decisions

What the brief did not settle.

- **On the line:** inside if the great-circle distance is at most 1.02 x radius.
- **Pipeline:** Node scripts in TypeScript, so that the build and the game share
  one name normaliser (`src/lib/normalize.ts`).
- **Siblings:** kit and Peakle are read from `C:\Users\Lenovo\Documents\github`.
- **Best score:** shortest path over cities of 300,000 or more, so that a
  smaller city can beat it.
- **Preview:** `?route` and `?r` exist only until launch.
- **Map:** its own canvas; SVG would redraw every border and `GameMap` pans and zooms.
