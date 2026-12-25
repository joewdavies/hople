// Fills src/data/routes.json, a route a day from `firstPuzzle` (src/game.ts) on.
// It only ever adds: a route that is in the file may have been played.
import { readFileSync, writeFileSync } from 'node:fs';
import { root } from './download.ts';
import { candidates, fame, schedule, shown, type Known } from './generate.ts';

/** The two routes of the launch days and a year more; raise it to add routes. */
const DAYS = 367;

type Saved = { from: { id: number }; to: { id: number }; path: number[] };
const file = `${root}src/data/routes.json`;
const saved: Saved[] = JSON.parse(readFileSync(file, 'utf8'));
const byId = new Map(fame.map((c) => [c.id, c]));
const known = ({ id }: { id: number }) => byId.get(id)!;
const city = ({ id, name, cc, lat, lon }: Known) => ({ id, name, cc, lat, lon });

const more =
  saved.length < DAYS
    ? schedule(
        candidates().good,
        DAYS - saved.length,
        saved.map((r) => ({ from: known(r.from), to: known(r.to) })),
      )
    : [];
const routes = [
  ...saved,
  ...more.map((r) => ({ from: city(r.from), to: city(r.to), path: r.path.map((c) => c.id) })),
];
if (more.length)
  writeFileSync(file, `[\n${routes.map((r) => JSON.stringify(r)).join(',\n')}\n]\n`);
// The game looks through these for the shortest route most like the player's.
writeFileSync(`${root}src/data/known.json`, `${JSON.stringify(shown())}\n`);
console.log(`${routes.length} routes, ${more.length} new`);
if (routes.length < DAYS) throw new Error(`no route left for day ${routes.length + 1}`);
