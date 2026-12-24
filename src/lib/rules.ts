import { geoDistance } from 'd3-geo';
import { normalize } from './normalize';

export type City = {
  id: string | number;
  name: string;
  cc: string;
  lat: number;
  lon: number;
  region?: string;
  population?: number;
  altNames?: string[];
};

/** A row of public/data/cities.json. */
export type CityRow = [
  City['id'],
  string,
  string,
  string,
  number,
  number,
  number,
  string[],
];

export const RADII = [450, 600, 800] as const;
/** A city that looks on the line is inside. */
const TOLERANCE = 1.02;
const EARTH_KM = 6371.0088;
const SUGGESTIONS = 6;
const WELL_KNOWN = 300_000;

export const radiusFrom = (search: string): number => {
  const r = Number(new URLSearchParams(search).get('r'));
  return (RADII as readonly number[]).includes(r) ? r : 600;
};

export const distanceKm = (a: City, b: City) =>
  geoDistance([a.lon, a.lat], [b.lon, b.lat]) * EARTH_KM;

export const inside = (center: City, city: City, radiusKm: number) =>
  distanceKm(center, city) <= radiusKm * TOLERANCE;

const population = (city: City) => city.population ?? 0;

export function buildIndex(rows: CityRow[]) {
  const entries = rows.map(
    ([id, name, cc, region, lat, lon, population, altNames]) => {
      const city: City = { id, name, cc, region, lat, lon, population };
      const key = normalize(name);
      const keys = new Set([key, ...altNames.map(normalize)]);
      keys.delete('');
      return { city, key, keys: [...keys] };
    },
  );
  const byKey = new Map<string, City[]>();
  const names = new Set<string>();
  /** "name|cc" of cities that need their region to be told apart. */
  const ambiguous = new Set<string>();
  for (const { city, keys } of entries) {
    for (const key of keys) {
      const list = byKey.get(key);
      if (list) list.push(city);
      else byKey.set(key, [city]);
    }
    const label = `${city.name}|${city.cc}`;
    if (names.has(label)) ambiguous.add(label);
    names.add(label);
  }
  return { entries, byKey, ambiguous, cities: entries.map((e) => e.city) };
}

export type CityIndex = ReturnType<typeof buildIndex>;

/**
 * The city a bare name means: the current one; else the largest inside the
 * circle; else the largest anywhere. Undefined: no such city.
 */
export function resolve(
  index: CityIndex,
  query: string,
  current: City,
  radiusKm: number,
): City | undefined {
  const matches = index.byKey.get(normalize(query)) ?? [];
  const here = matches.find((c) => c.id === current.id);
  if (here) return here;
  const near = matches.filter((c) => inside(current, c, radiusKm));
  return (near.length ? near : matches).reduce<City | undefined>(
    (best, c) => (!best || population(c) > population(best) ? c : best),
    undefined,
  );
}

const NON_LATIN = /[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u;

/**
 * Ranked by how well the name matches, then population; never by position.
 * Under three characters only a complete name counts, except non-Latin ones.
 */
export function suggest(index: CityIndex, query: string): City[] {
  const q = normalize(query);
  if (!q) return [];
  const exactOnly = query.trim().length < 3 && !NON_LATIN.test(query);
  const found: { city: City; rank: number }[] = [];
  // shortcut: a linear scan per keystroke; index by prefix if it ever lags.
  for (const { city, key, keys } of index.entries) {
    const rank =
      key === q
        ? 0
        : keys.includes(q)
          ? 1
          : exactOnly
            ? undefined
            : key.startsWith(q)
              ? 2
              : keys.some((k) => k.startsWith(q))
                ? 3
                : undefined;
    if (rank !== undefined) found.push({ city, rank });
  }
  return found
    .sort((a, b) => a.rank - b.rank || population(b.city) - population(a.city))
    .slice(0, SUGGESTIONS)
    .map((f) => f.city);
}

/**
 * The best known route, over well-known cities only, so that a player who knows
 * smaller ones can beat it.
 */
export const bestKnownRoute = (
  cities: readonly City[],
  from: City,
  to: City,
  radiusKm: number,
) =>
  shortestPath(
    cities.filter((c) => population(c) >= WELL_KNOWN),
    from,
    to,
    radiusKm,
  );

/**
 * The fewest cities to type to get from `from` to within reach of `to`, larger
 * cities preferred; null if there is no way. Breadth-first.
 */
export function shortestPath(
  cities: readonly City[],
  from: City,
  to: City,
  radiusKm: number,
): City[] | null {
  if (inside(from, to, radiusKm)) return [];
  const rad = Math.PI / 180;
  const point = (city: City) => {
    const cos = Math.cos(city.lat * rad);
    return {
      city,
      x: cos * Math.cos(city.lon * rad),
      y: cos * Math.sin(city.lon * rad),
      z: Math.sin(city.lat * rad),
    };
  };
  type Node = ReturnType<typeof point> & { previous?: Node };
  // The same circle as `inside`, as a dot product, which is far quicker.
  const limit = Math.cos((radiusKm * TOLERANCE) / EARTH_KM);
  const near = (a: Node, b: Node) => a.x * b.x + a.y * b.y + a.z * b.z >= limit;
  const goal: Node = point(to);
  let frontier: Node[] = [point(from)];
  let rest: Node[] = cities
    .filter((c) => c.id !== from.id && c.id !== to.id)
    .sort((a, b) => population(b) - population(a))
    .map(point);
  while (frontier.length) {
    const next: Node[] = [];
    for (const node of frontier) {
      const left: Node[] = [];
      for (const other of rest) {
        if (!near(node, other)) {
          left.push(other);
          continue;
        }
        other.previous = node;
        if (near(other, goal)) {
          const path: City[] = [];
          for (let n: Node = other; n.previous; n = n.previous)
            path.unshift(n.city);
          return path;
        }
        next.push(other);
      }
      rest = left;
    }
    frontier = next;
  }
  return null;
}
