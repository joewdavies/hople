// The rules a day's route must meet, and a schedule of routes that meets them.
import { readFileSync } from 'node:fs';
import { geoContains, geoDistance, geoInterpolate } from 'd3-geo';
import { feature } from 'topojson-client';
import { routeRadiusKm } from '../src/lib/radius.ts';
import { type City, distanceKm } from '../src/lib/rules.ts';

export type Known = City & { continent: string; fame: number; population: number };

/**
 * The best known cities of each continent: a route starts and ends at one. By
 * continent, as the four Wikipedias read most about Europe.
 */
export const ENDPOINTS: Record<string, number> = { EU: 55, AS: 55, NA: 40, AF: 25, SA: 15, OC: 6 };
/** The same for cities the best route may use, and that count as a choice. */
export const WELL_KNOWN: Record<string, number> = { EU: 160, AS: 170, NA: 110, AF: 60, SA: 40, OC: 13 };
export const MIN_CHOICES = 3;
/** Cities on a shortest route, at every step. */
export const MIN_OPTIONS = 2;
/** London to Sydney. Nearly opposite cities make a map of the wrong side of the world. */
export const MAX_KM = 17000;
export const MAX_TYPED = 6;
/** Days before a city is a start or destination again. */
export const GAP = 50;
/** Most starts and destinations in one continent. */
export const MAX_CONTINENT = 0.3;

/**
 * No start, destination or suggested city here: at war, or with fighting or strikes that reach
 * its big cities (Wikipedia's list of ongoing conflicts, 2026-12-25).
 */
export const WAR = new Set(
  'UA RU SD SS MM CD CF SO ML BF NE YE IL PS SY LB IR IQ AF PK HT LY ET VE'.split(' '),
);

// Hong Kong and Macau count as China, Puerto Rico as the United States.
const PART_OF: Record<string, string> = { HK: 'CN', MO: 'CN', PR: 'US' };
export const country = (c: City) => PART_OF[c.cc] ?? c.cc;

const read = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
/** Best known first (fame.ts). */
export const fame: Known[] = read('fame.json');
const best = (counts: Record<string, number>) => {
  const left = { ...counts };
  return fame.filter((c) => left[c.continent]!-- > 0);
};
export const known = best(WELL_KNOWN);
/** What a shown route may pass through: src/data/known.json. */
export const shown = () => known.filter((c) => !WAR.has(c.cc)).map((c) => c.id);
const endpoints = new Set(best(ENDPOINTS));

const borders = read('../public/data/borders.json');
// Each piece of land with its box, which spares most of the slow checks.
const lands = (feature(borders, borders.objects.countries) as any).features.flatMap((f: any) =>
  (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).map(
    (coordinates: number[][][]) => {
      const lons = coordinates[0]!.map((p) => p[0]!);
      const lats = coordinates[0]!.map((p) => p[1]!);
      return {
        cc: f.id as string,
        shape: { type: 'Polygon' as const, coordinates },
        box: [Math.min(...lons), Math.min(...lats), Math.max(...lons), Math.max(...lats)],
      };
    },
  ),
) as { cc: string; shape: GeoJSON.Polygon; box: [number, number, number, number] }[];
const seen = new Map<string, string | undefined>();
/** The country at a point, to the nearest half degree. */
function countryAt(point: [number, number]) {
  const [lon, lat] = point.map((n) => Math.round(n * 2) / 2) as [number, number];
  const key = `${lon},${lat}`;
  if (!seen.has(key))
    seen.set(
      key,
      lands.find(
        ({ box: [w, s, e, n], shape }) =>
          lon >= w && lon <= e && lat >= s && lat <= n && geoContains(shape, [lon, lat]),
      )?.cc,
    );
  return seen.get(key);
}

/** Whether most of the straight way lies in one country. */
export function mainlyOneCountry(from: City, to: City) {
  const at = geoInterpolate([from.lon, from.lat], [to.lon, to.lat]);
  const STEPS = 20;
  const count = new Map<string, number>();
  for (let i = 0; i <= STEPS; i++) {
    const cc = countryAt(at(i / STEPS));
    if (cc) count.set(cc, (count.get(cc) ?? 0) + 1);
  }
  return Math.max(0, ...count.values()) > (STEPS + 1) / 2;
}

/** Whether one country holds more than half of the cities typed. */
export const mostlyOneCountry = (path: City[]) =>
  path.some((c) => 2 * path.filter((d) => country(d) === country(c)).length > path.length);

type Ends = { from: Known; to: Known };

export type Route = Ends & {
  /** The best known of the shortest routes: the cities typed. */
  path: Known[];
  /** At each step, how many cities lie on a shortest route. */
  options: number[];
  /** At each step of `path`, the well-known cities that lead on. */
  choices: number[];
};

const distance = known.map((a) => Float64Array.from(known, (b) => distanceKm(a, b)));
/** The other cities, nearest first. */
const nearest = distance.map((km, i) =>
  known.map((_, j) => j).filter((j) => j !== i).sort((a, b) => km[a]! - km[b]!),
);

/** The shortest route over well-known cities, and how much choice it leaves; null: none. */
export function solve(from: Known, to: Known): Route | null {
  const radius = routeRadiusKm(distanceKm(from, to));
  // The same as `inside` in the game's rules, which the test holds it to.
  const limit = radius * 1.02;
  const a = known.indexOf(from);
  const b = known.indexOf(to);
  const toGo = distance[b]!;
  const inCircle = new Map<number, number[]>();
  const near = (i: number) => {
    let list = inCircle.get(i);
    if (!list) {
      const end = nearest[i]!.findIndex((j) => distance[i]![j]! > limit);
      inCircle.set(i, (list = end < 0 ? nearest[i]! : nearest[i]!.slice(0, end)));
    }
    return list;
  };

  // left[i]: cities still to type from there; reaching the destination costs none.
  const left = new Int8Array(known.length).fill(-1);
  let layer = near(b).filter((i) => i !== a);
  layer.forEach((i) => (left[i] = 0));
  for (let n = 1; layer.length && left[a] === -1; n++) {
    const next: number[] = [];
    for (const i of layer)
      for (const j of near(i))
        if (j !== b && left[j] === -1) {
          left[j] = n;
          next.push(j);
        }
    layer = next;
  }
  const typed = left[a]!;
  if (typed < 1) return null;

  // Leading on: nearer to the destination, and at most one guess lost by it.
  const leadOn = (i: number) =>
    near(i).filter((j) => toGo[j]! < toGo[i]! && left[j]! >= 0 && left[j]! <= left[i]!).length;

  // Best way to each city, layer by layer: the most famous one with choice throughout.
  type Way = { path: number[]; fame: number; choices: number[] };
  let ways = new Map<number, Way>([[a, { path: [], fame: 0, choices: [] }]]);
  const options: number[] = [];
  for (let still = typed - 1; still >= 0; still--) {
    const next = new Map<number, Way>();
    for (const [i, way] of ways) {
      const choices = leadOn(i);
      if (choices < MIN_CHOICES) continue;
      for (const j of near(i)) {
        if (left[j] !== still) continue;
        // Through a war zone only when there is no other way: then the rules turn it down.
        const sum = way.fame + (WAR.has(known[j]!.cc) ? 0 : known[j]!.fame);
        if (sum > (next.get(j)?.fame ?? -1))
          next.set(j, { path: [...way.path, j], fame: sum, choices: [...way.choices, choices] });
      }
    }
    ways = next;
    options.push(ways.size);
  }
  if (!ways.size) return null;
  const best = [...ways.values()].reduce((x, y) => (y.fame > x.fame ? y : x));
  return {
    from,
    to,
    path: best.path.map((i) => known[i]!),
    options,
    choices: best.choices,
  };
}

/** The rules a route breaks; empty: a good route. */
export function broken(r: Route): string[] {
  const rules: Record<string, boolean> = {
    'start and destination well known': [r.from, r.to].every((c) => endpoints.has(c)),
    'different countries': country(r.from) !== country(r.to),
    'no war zone': ![r.from, ...r.path, r.to].some((c) => WAR.has(c.cc)),
    'map can show it': distanceKm(r.from, r.to) <= MAX_KM,
    'short enough': r.path.length <= MAX_TYPED,
    // No step hangs on one city.
    'more than one good route': r.options.every((n) => n >= MIN_OPTIONS),
    'three choices at every step': r.choices.every((n) => n >= MIN_CHOICES),
    'cities of several countries': !mostlyOneCountry(r.path),
    'crosses several countries': !mainlyOneCountry(r.from, r.to),
  };
  return Object.keys(rules).filter((rule) => !rules[rule]);
}

/** Every good route, one per pair of cities, with a count of what ruled the others out. */
export function candidates() {
  const ends = [...endpoints].filter((c) => !WAR.has(c.cc));
  const out: Record<string, number> = {};
  const good: Route[] = [];
  let pairs = 0;
  ends.forEach((a, i) => {
    for (let j = i + 1; j < ends.length; j++) {
      const b = ends[j]!;
      if (country(a) === country(b)) continue;
      // The better known city is the start of one half of the routes.
      const [from, to] = (i + j) % 2 ? [a, b] : [b, a];
      pairs++;
      const route = solve(from, to);
      const why = route ? broken(route) : ['a way with three choices at every step'];
      if (route && !why.length) good.push(route);
      for (const rule of why) out[rule] = (out[rule] ?? 0) + 1;
    }
  });
  return { good, out, pairs, ends: ends.length };
}

/** What a tight route costs in the schedule: 22 in the first year. */
const TIGHT = 12;

/** Short, medium or long, so that the days differ. */
const length = (r: Ends) => {
  const km = distanceKm(r.from, r.to);
  return km < 4000 ? 'short' : km < 9000 ? 'medium' : 'long';
};

/** The same shuffle every time for a seed. */
function shuffled<T>(list: T[], seed: number) {
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  return list
    .map((item) => ({ item, key: random() }))
    .sort((a, b) => a.key - b.key)
    .map(({ item }) => item);
}

const pair = (r: Ends) => [r.from.id, r.to.id].sort().join();

/** The first of 40 shuffles that fills the days, as one can run into a dead end. */
export function schedule(good: Route[], days: number, before: Ends[] = []): Route[] {
  let longest: Route[] = [];
  for (let seed = 1; seed <= 40 && longest.length < days; seed++) {
    const next = fill(good, days, before, seed);
    if (next.length > longest.length) longest = next;
  }
  return longest;
}

/**
 * One route a day, after the routes of the days `before`: the cities, countries,
 * continents and lengths used least so far come first. Shorter than `days` when
 * no route is left that keeps the rules.
 */
function fill(good: Route[], days: number, before: Ends[], seed: number): Route[] {
  const played = new Set(before.map(pair));
  const pool = new Set(shuffled(good, seed).filter((r) => !played.has(pair(r))));
  const chosen: Route[] = [];
  const uses = new Map<string, number>();
  const last = new Map<City['id'], number>();
  const used = (key: string) => uses.get(key) ?? 0;
  const use = (key: string) => uses.set(key, used(key) + 1);
  const play = (r: Ends, day: number) => {
    use(length(r));
    for (const c of [r.from, r.to]) {
      last.set(c.id, day);
      [String(c.id), country(c), c.continent].forEach(use);
    }
  };
  before.forEach(play);
  for (let day = before.length; day < before.length + days; day++) {
    let best: Route | undefined;
    let least = Infinity;
    const cap = Math.max(2, Math.floor(MAX_CONTINENT * 2 * (day + 1)));
    const yesterday = chosen.at(-1) ?? before.at(-1);
    for (const r of pool) {
      const ends = [r.from, r.to];
      if (ends.some((c) => day - (last.get(c.id) ?? -Infinity) < GAP)) continue;
      const own = (k: string) => ends.filter((c) => c.continent === k).length;
      if (ends.some((c) => used(c.continent) + own(c.continent) > cap)) continue;
      const cost =
        ends.reduce(
          (n, c) => n + 3 * used(String(c.id)) + used(country(c)) / 3 + (6 * used(c.continent)) / (day + 1),
          (9 * used(length(r))) / (day + 1),
        ) +
        // Too easy rather than too hard: a step with only two good cities is a last resort.
        (Math.min(...r.options) < 3 ? TIGHT : 0) +
        // Not the same part of the world two days running.
        (yesterday &&
        geoDistance([yesterday.from.lon, yesterday.from.lat], [r.from.lon, r.from.lat]) < 0.5
          ? 2
          : 0);
      if (cost < least) [best, least] = [r, cost];
    }
    if (!best) break;
    pool.delete(best);
    chosen.push(best);
    play(best, day);
  }
  return chosen;
}
