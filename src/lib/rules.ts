import { geoDistance, geoInterpolate } from 'd3-geo';
import { normalize } from './normalize.ts';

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

/** A row of the files in public/data/cities/. */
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

/** A city that looks on the line is inside. */
export const TOLERANCE = 1.02;
export const EARTH_KM = 6371.0088;
const SUGGESTIONS = 6;
/** So many times larger, a city comes before a small one of the exact name. */
const FAR_LARGER = 50;

export const distanceKm = (a: City, b: City) =>
  geoDistance([a.lon, a.lat], [b.lon, b.lat]) * EARTH_KM;

export const inside = (center: City, city: City, radiusKm: number) =>
  distanceKm(center, city) <= radiusKm * TOLERANCE;

const population = (city: City) => city.population ?? 0;

export function buildIndex(rows: CityRow[]) {
  const index = {
    entries: [] as Entry[],
    byId: new Map<City['id'], Entry>(),
    byKey: new Map<string, City[]>(),
    cities: [] as City[],
  };
  addRows(index, rows);
  return index;
}

type Entry = { city: City; key: string; keys: string[]; bits: number[] };

/**
 * Adds rows to the index in place. A city already there only gains the names it
 * did not have: each shard carries just its own.
 */
export function addRows(index: CityIndex, rows: CityRow[]) {
  for (const [id, name, cc, region, lat, lon, population, altNames] of rows) {
    let entry = index.byId.get(id);
    const names = entry ? altNames : [name, ...altNames];
    if (!entry) {
      const city: City = { id, name, cc, region, lat, lon, population };
      entry = { city, key: normalize(name), keys: [], bits: [] };
      index.byId.set(id, entry);
      index.entries.push(entry);
      index.cities.push(city);
    }
    for (const key of names.map(normalize)) {
      if (!key || entry.keys.includes(key)) continue;
      entry.keys.push(key);
      entry.bits.push(letterBits(key));
      const list = index.byKey.get(key);
      if (list) list.push(entry.city);
      else index.byKey.set(key, [entry.city]);
    }
  }
}

/**
 * Keys whose files may hold the name meant by an unknown one: a letter dropped
 * or two swapped among the first three.
 */
export function variants(key: string): string[] {
  const c = [...key];
  return c.slice(0, 3).flatMap((letter, i) => {
    const dropped = [...c.slice(0, i), ...c.slice(i + 1)].join('');
    const next = c[i + 1];
    return next === undefined
      ? [dropped]
      : [dropped, [...c.slice(0, i), next, letter, ...c.slice(i + 2)].join('')];
  });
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

/** Names not to be charged again: outside the circle since the last hop. */
export const triedSinceHop = (
  guesses: readonly { city: City; inside: boolean }[],
) =>
  new Set(
    guesses
      .slice(guesses.findLastIndex((g) => g.inside) + 1)
      .map((g) => g.city.id),
  );

// Rows of the count below, reused: it runs for thousands of names a keystroke.
let two = new Uint8Array(64);
let one = new Uint8Array(64);
let row = new Uint8Array(64);

/**
 * The fewest slips (wrong, missing, extra or swapped letters) from `q` to `key`
 * or to the start of it; `max + 1` when there are more than `max`.
 */
export function typos(q: string, key: string, max: number): number {
  const m = q.length;
  const n = Math.min(key.length, m + max);
  const over = max + 1;
  if (n < m - max || n + 1 >= row.length) return over;
  for (let j = 0; j <= n + 1; j++) one[j] = j;
  for (let i = 1; i <= m; i++) {
    // Only cells within `max` of the diagonal can still be in reach.
    const start = Math.max(1, i - max);
    const end = Math.min(n, i + max);
    row[start - 1] = start === 1 ? Math.min(i, over) : over;
    let least = row[start - 1]!;
    for (let j = start; j <= end; j++) {
      let d = one[j - 1]! + (q[i - 1] === key[j - 1] ? 0 : 1);
      if (one[j]! + 1 < d) d = one[j]! + 1;
      if (row[j - 1]! + 1 < d) d = row[j - 1]! + 1;
      if (
        i > 1 &&
        j > 1 &&
        q[i - 1] === key[j - 2] &&
        q[i - 2] === key[j - 1] &&
        two[j - 2]! + 1 < d
      )
        d = two[j - 2]! + 1;
      row[j] = d;
      if (d < least) least = d;
    }
    if (least > max) return over;
    row[end + 1] = over;
    [two, one, row] = [one, row, two];
  }
  let least = over;
  for (let j = Math.max(0, m - max); j <= n; j++)
    if (one[j]! < least) least = one[j]!;
  return least;
}

/** The letters in a name, a bit each (some shared). */
const letterBits = (key: string) => {
  let bits = 0;
  for (let i = 0; i < key.length; i++) bits |= 1 << (key.charCodeAt(i) % 32);
  return bits;
};

/** A slip brings in one letter at most that the name does not have. */
const mayBeClose = (bits: number, keyBits: number, max: number) => {
  let missing = bits & ~keyBits;
  for (let i = 0; i < max; i++) missing &= missing - 1;
  return !missing;
};

/**
 * Whether the starts can be a slip apart, to spare most names the full count.
 * shortcut: two slips within the first two letters are not forgiven.
 */
const startsAlike = (q: string, key: string) =>
  q[0] === key[0] || q[1] === key[1] || q[0] === key[1] || q[1] === key[0];

const NON_LATIN = /[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u;

/**
 * Ranked by how well the name matches, then population; never by position. Only
 * a far larger city comes before a complete name.
 * Under three characters only a complete name counts, except non-Latin ones.
 * Room left over goes to close matches: fewest typos, then population.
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
  const max = q.length < 4 ? 0 : q.length < 8 ? 1 : 2;
  if (max && found.length < SUGGESTIONS) {
    const exact = new Set(found.map((f) => f.city));
    const bits = letterBits(q);
    for (const { city, keys, bits: theirs } of index.entries) {
      if (exact.has(city)) continue;
      let least = max + 1;
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i]!;
        if (startsAlike(q, k) && mayBeClose(bits, theirs[i]!, max))
          least = Math.min(least, typos(q, k, max));
      }
      // After every true match, whose ranks end at 3.
      if (least <= max) found.push({ city, rank: 3 + least });
    }
  }
  found.sort(
    (a, b) => a.rank - b.rank || population(b.city) - population(a.city),
  );
  // Jakar, in Bhutan, must not slip under the finger of who types Jakarta.
  const first = found[0];
  if (first && first.rank < 2) {
    const larger = found
      .filter(
        ({ city, rank }) =>
          rank <= 2 &&
          population(city) >
            FAR_LARGER * Math.max(1000, population(first.city)),
      )
      .sort((a, b) => population(b.city) - population(a.city))[0];
    if (larger) found.unshift(...found.splice(found.indexOf(larger), 1));
  }
  return found.slice(0, SUGGESTIONS).map((f) => f.city);
}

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

/**
 * Of all the shortest ways from `from` to within reach of `to`, the one that
 * keeps closest to the way the player went; null if there is none.
 */
export function shortestLike(
  cities: readonly City[],
  from: City,
  to: City,
  radiusKm: number,
  went: readonly City[],
): City[] | null {
  const stops = [from, ...went, to];
  const line = stops.slice(1).flatMap((stop, i) => {
    const before = stops[i]!;
    const way = geoInterpolate([before.lon, before.lat], [stop.lon, stop.lat]);
    return Array.from({ length: 9 }, (_, n) => way(n / 8));
  });
  type Node = { city: City; away: number; next?: Node };
  const node = (city: City): Node => ({
    city,
    away: Math.min(...line.map((p) => geoDistance(p, [city.lon, city.lat]))),
  });
  let rest = cities.filter((c) => c.id !== from.id && c.id !== to.id).map(node);
  // From the destination back; `away` adds up on the way.
  let layer: Node[] = [{ city: to, away: 0 }];
  while (layer.length) {
    const reached = layer
      .filter(({ city }) => inside(from, city, radiusKm))
      .sort((a, b) => a.away - b.away)[0];
    if (reached) {
      const path: City[] = [];
      for (let n = reached; n.next; n = n.next) path.push(n.city);
      return path;
    }
    const found: Node[] = [];
    rest = rest.filter((n) => {
      const next = layer
        .filter(({ city }) => inside(n.city, city, radiusKm))
        .sort((a, b) => a.away - b.away)[0];
      if (next) found.push({ ...n, away: n.away + next.away, next });
      return !next;
    });
    layer = found;
  }
  return null;
}
