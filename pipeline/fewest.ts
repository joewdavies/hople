// Adds `fewest` to the routes that a player can beat over well-known cities alone:
// a way in FEWEST cities, the easiest to think of. Run after routes.ts.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { root } from './download.ts';
import { shown, WAR } from './generate.ts';
import { routeRadiusKm } from '../src/lib/radius.ts';
import { distanceKm, EARTH_KM, TOLERANCE, type City, type CityRow } from '../src/lib/rules.ts';

/**
 * No route takes fewer: it is 5.15 circles long, and five hops reach 5.1
 * (radius.ts, and the tolerance in rules.ts).
 */
const FEWEST = 5;

type Place = City & { population: number; at: [number, number, number] };
type Way = { city: Place; cost: number; before?: Way };

const dir = `${root}public/data/cities/`;
const rows = new Map<City['id'], CityRow>();
for (const file of readdirSync(dir).filter((f) => f !== 'index.json'))
  for (const row of JSON.parse(readFileSync(dir + file, 'utf8')) as CityRow[])
    rows.set(row[0], row);
const places: Place[] = [...rows.values()].map(([id, name, cc, , lat, lon, population]) => {
  const [y, x] = [(lat * Math.PI) / 180, (lon * Math.PI) / 180];
  const at: Place['at'] = [Math.cos(y) * Math.cos(x), Math.cos(y) * Math.sin(x), Math.sin(y)];
  return { id, name, cc, lat, lon, population, at };
});
const byId = new Map(places.map((c) => [c.id, c]));
/** `inside` of the game as a dot product, which is far quicker; the test holds the result to it. */
const within = (km: number) => {
  const least = Math.cos(Math.min(Math.PI, (km * TOLERANCE) / EARTH_KM));
  return (a: Place, b: Place) => a.at[0] * b.at[0] + a.at[1] * b.at[1] + a.at[2] * b.at[2] >= least;
};
const known = new Set<City['id']>(shown());
/** How hard a city is to think of: 0 for a well-known one. */
const cost = (c: Place) => (known.has(c.id) ? 0 : 9 - Math.log10(c.population + 1));

function fewest(from: Place, to: Place) {
  const radius = routeRadiusKm(distanceKm(from, to));
  const near = Array.from({ length: FEWEST + 1 }, (_, n) => within(n * radius));
  // Small towns, then war zones, only when nothing else will do.
  for (const war of [false, true])
    for (const least of [300_000, 100_000, 30_000, 10_000, 3000, 0]) {
      const pool = places.filter(
        (c) => c.population >= least && (war || !WAR.has(c.cc)) && c.id !== from.id && c.id !== to.id,
      );
      let ways: Way[] = [{ city: from, cost: 0 }];
      for (let n = 1; n <= FEWEST; n++) {
        ways.sort((a, b) => a.cost - b.cost);
        ways = pool.flatMap((city) => {
          if (!near[n]!(from, city) || !near[FEWEST + 1 - n]!(city, to)) return [];
          const before = ways.find((w) => near[1]!(w.city, city));
          return before ? [{ city, cost: before.cost + cost(city), before }] : [];
        });
      }
      const best = ways.sort((a, b) => a.cost - b.cost)[0];
      if (!best) continue;
      const path: Place[] = [];
      for (let w = best; w.before; w = w.before) path.unshift(w.city);
      return path;
    }
  throw new Error(`${from.name} to ${to.name} takes more than ${FEWEST}`);
}

const file = `${root}src/data/routes.json`;
type Saved = { from: City; to: City; path: number[]; fewest?: City['id'][] };
const routes: Saved[] = JSON.parse(readFileSync(file, 'utf8'));
let small = 0;
for (const r of routes) {
  if (r.path.length === FEWEST || r.fewest) continue;
  const path = fewest(byId.get(r.from.id)!, byId.get(r.to.id)!);
  r.fewest = path.map((c) => c.id);
  const least = Math.min(...path.map((c) => c.population));
  if (least < 100_000 || path.some((c) => WAR.has(c.cc))) {
    small++;
    console.log(`${r.from.name} → ${r.to.name}: ${path.map((c) => `${c.name} ${c.cc} ${c.population}`).join(', ')}`);
  }
}
writeFileSync(file, `[\n${routes.map((r) => JSON.stringify(r)).join(',\n')}\n]\n`);
console.log(`${routes.filter((r) => r.fewest).length} routes with a shorter way, ${small} over a small town or a war zone`);
