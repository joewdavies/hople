import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import {
  broken,
  country,
  fame,
  GAP,
  known,
  mainlyOneCountry,
  MAX_CONTINENT,
  schedule,
  shown,
  solve,
  WAR,
  type Known,
  type Route,
} from '../../pipeline/generate';
import listed from '../../src/data/known.json';
import shipped from '../../src/data/routes.json';
import { SAMPLES, sampleRoute } from '../../src/game';
import { routeRadiusKm } from '../../src/lib/radius';
import {
  distanceKm,
  inside,
  shortestPath,
  type CityRow,
  shortestLike,
  TOLERANCE,
} from '../../src/lib/rules';

const DAYS = 365;
const byId = new Map(fame.map((c) => [c.id, c]));
// What the game plays. The first two are older than the rules.
const year = shipped.slice(2).map((r) => {
  const route = solve(byId.get(r.from.id)!, byId.get(r.to.id)!)!;
  return { ...route, path: r.path.map((id) => byId.get(id)!) };
});
const find = (name: string) => fame.find((c) => c.name === name)!;
const lisbonBerlin: Route = {
  from: find('Lisbon'),
  to: find('Berlin'),
  path: ['Madrid', 'Zaragoza', 'Lyon', 'Zürich', 'Prague'].map(
    (name) => find(name) ?? find('Paris'),
  ),
  options: [3, 3, 3, 3, 3],
  choices: [3, 3, 3, 3, 3],
};

test('the fame list has nearly every city of the old hand-written list', () => {
  const hand = readFileSync('tests/data/famous.txt', 'utf8').trim().split('\n');
  const has = new Set(known.map((c) => `${c.name}:${c.cc}`));
  const missing = hand.filter((c) => !has.has(c));
  expect(missing.length, missing.join()).toBeLessThan(hand.length * 0.05);
});

test('each rule turns down a route that breaks it', () => {
  const but = (change: Partial<Route>) =>
    broken({ ...lisbonBerlin, ...change });
  expect(but({})).toEqual([]);
  expect(but({ from: fame.at(-1)! })).toContain(
    'start and destination well known',
  );
  expect(but({ from: find('Munich') })).toContain('different countries');
  expect(but({ from: find('Kyiv') })).toContain('no war zone');
  expect(but({ path: Array<Known>(7).fill(find('Paris')) })).toContain(
    'short enough',
  );
  expect(but({ from: find('Auckland'), to: find('Marrakesh') })).toContain(
    'map can show it',
  );
  expect(but({ options: [3, 1, 3] })).toContain('more than one good route');
  expect(but({ choices: [3, 2, 3] })).toContain('three choices at every step');
  expect(but({ path: [find('Paris'), find('Lyon')] })).toContain(
    'cities of several countries',
  );
  expect(but({ from: find('Hanoi'), to: find('Beijing') })).toContain(
    'crosses several countries',
  );
});

test('Hong Kong is China', () => {
  expect(country(find('Hong Kong'))).toBe('CN');
  expect(mainlyOneCountry(find('Hong Kong'), find('Beijing'))).toBe(true);
});

test('a year of routes keeps every rule, by the game’s own distance', () => {
  expect(year).toHaveLength(DAYS);
  for (const r of year) {
    const name = `${r.from.name} to ${r.to.name}`;
    expect(broken(r), name).toEqual([]);
    const radius = routeRadiusKm(distanceKm(r.from, r.to));
    const stops = [r.from, ...r.path, r.to];
    stops.slice(1).forEach((c, i) => {
      const at = stops[i]!;
      expect(inside(at, c, radius), name).toBe(true);
      if (c === r.to) return;
      // Counted afresh: at least three well-known cities nearer to the end.
      const nearer = known.filter(
        (k) =>
          k !== at &&
          inside(at, k, radius) &&
          distanceKm(k, r.to) < distanceKm(at, r.to),
      );
      expect(nearer.length, name).toBeGreaterThanOrEqual(3);
    });
    // The game's own search finds nothing shorter.
    expect(shortestPath(known, r.from, r.to, radius), name).toHaveLength(
      r.path.length,
    );
  }
});

test('a year of routes is spread over the world and does not repeat itself', () => {
  const last = new Map<Known['id'], number>();
  const continents = new Map<string, number>();
  year.forEach((r, day) => {
    for (const c of [r.from, r.to]) {
      expect(day - (last.get(c.id) ?? -Infinity)).toBeGreaterThanOrEqual(GAP);
      last.set(c.id, day);
      continents.set(c.continent, (continents.get(c.continent) ?? 0) + 1);
      expect(WAR.has(c.cc)).toBe(false);
    }
  });
  const pairs = year.map((r) => [r.from.id, r.to.id].sort().join());
  expect(new Set(pairs).size).toBe(DAYS);
  expect(continents.size).toBe(6);
  expect(Math.max(...continents.values())).toBeLessThanOrEqual(
    2 * DAYS * MAX_CONTINENT,
  );
});

test('every city of every route loads at once, where the route says', () => {
  const core = JSON.parse(
    readFileSync('public/data/cities/core.json', 'utf8'),
  ) as CityRow[];
  const rows = new Map(core.map((r) => [r[0], r]));
  for (const r of shipped) {
    for (const c of [r.from, r.to])
      expect(rows.get(c.id)?.slice(1, 6), c.name).toEqual([
        c.name,
        c.cc,
        expect.any(String),
        c.lat,
        c.lon,
      ]);
    // Also the two older ones: the path can be played and arrives.
    const radius = routeRadiusKm(distanceKm(r.from, r.to));
    const path = r.path.map((id) => {
      const [, name, cc, , lat, lon] = rows.get(id)!;
      return { id, name, cc, lat, lon };
    });
    [...path, r.to].forEach((c, i) =>
      expect(inside(path[i - 1] ?? r.from, c, radius), c.name).toBe(true),
    );
  }
});

test('no way in the game is shorter than the one a route shows', () => {
  const core: CityRow[] = JSON.parse(
    readFileSync('public/data/cities/core.json', 'utf8'),
  );
  const rows = new Map(core.map((r) => [r[0], r]));
  for (const r of shipped) {
    const name = `${r.from.name} to ${r.to.name}`;
    const radius = routeRadiusKm(distanceKm(r.from, r.to));
    const path = (r.fewest ?? r.path).map((id) => {
      const [, city, cc, , lat, lon] = rows.get(id)!;
      return { id, name: city, cc, lat, lon };
    });
    [r.from, ...path, r.to].reduce((a, b) => {
      expect(inside(a, b, radius), `${name}: ${b.name}`).toBe(true);
      return b;
    });
    // One city fewer cannot reach it, whatever the cities: as many circles as
    // hops, end to end, fall short.
    expect(path.length * radius * TOLERANCE, name).toBeLessThan(
      distanceKm(r.from, r.to),
    );
  }
});

test('the schedule goes on from the days before and keeps their gap', () => {
  const [first, second] = year;
  expect(schedule([first!, second!], 5, [first!])).toEqual([second]);
});

test('no way over water without cities', () => {
  expect(solve(find('Honolulu'), find('Tokyo'))).toBeNull();
});

test('few routes of the year have a step with only two good cities', () => {
  const tight = year.filter((r) => Math.min(...r.options) < 3);
  expect(tight.length).toBeLessThan(DAYS / 10);
});

test('every sample is a route, and no other number is', () => {
  const names = SAMPLES.map((_, i) => {
    const route = sampleRoute(i + 1, shipped);
    return route && `${route.from.name}-${route.to.name}`;
  });
  expect(names).toEqual([
    'Dakar-Melbourne',
    'London-Sydney',
    'Lisbon-Berlin',
    'Krakow-London',
    'San Francisco-Johannesburg',
    'Kuala Lumpur-Miami',
  ]);
  for (const n of [0, 7, -1, NaN])
    expect(sampleRoute(n, shipped)).toBeUndefined();
});

test('the shortest route shown keeps to the side the player took', () => {
  expect(listed).toEqual(shown());
  const cities = known.filter((c) => listed.includes(c.id as number));
  const { from, to, path } = sampleRoute(1, shipped)!;
  const radius = routeRadiusKm(distanceKm(from, to));
  const like = (...went: string[]) =>
    shortestLike(
      cities,
      from,
      to,
      radius,
      went.map((name) => fame.find((c) => c.name === name)!),
    )!;
  const south = like('Lagos', 'Khartoum', 'Colombo', 'Singapore', 'Perth');
  const north = like('Madrid', 'Istanbul', 'Colombo', 'Singapore', 'Perth');
  for (const route of [south, north]) {
    expect(route).toHaveLength(path.length);
    [from, ...route, to].reduce((a, b) => {
      expect(distanceKm(a, b)).toBeLessThanOrEqual(radius * 1.02);
      return b;
    });
  }
  const europe = (route: typeof south) =>
    route.filter((c) => (c as Known).continent === 'EU').length;
  expect(europe(south)).toBe(0);
  expect(europe(north)).toBeGreaterThan(0);
  // A shortest route of their own is the one shown.
  expect(like(...south.map((c) => c.name))).toEqual(south);
});
