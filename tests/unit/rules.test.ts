import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import routes from '../../src/data/routes.json';
import { routeFor } from '../../src/game';
import { normalize } from '../../src/lib/normalize';
import {
  bestKnownRoute,
  buildIndex,
  distanceKm,
  inside,
  resolve,
  shortestPath,
  suggest,
  triedSinceHop,
  typos,
  variants,
  type City,
  type CityRow,
} from '../../src/lib/rules';
import { loadCities } from '../../src/lib/cities';
import { routeRadiusKm } from '../../src/lib/radius';

// Along the equator, one degree is about 111 km.
const row = (
  id: number,
  name: string,
  lon: number,
  population = 1000,
  alt: string[] = [],
  region = '',
): CityRow => [id, name, 'US', region, 0, lon, population, alt];
const index = buildIndex([
  row(1, 'Start', 0),
  row(2, 'Middle', 5),
  row(3, 'End', 14),
  row(4, 'Springfield', 3, 10, [], 'A'),
  row(5, 'Springfield', 40, 900, [], 'B'),
  row(6, 'Springfield', 4, 20, [], 'C'),
  row(7, 'Tokyo', 100, 5000, ['東京']),
  row(8, 'Middleton', 9, 9000),
]);
const city = (id: number) => index.cities.find((c) => c.id === id)!;

describe('normalize', () => {
  it.each([
    ['Köln', 'Koeln'],
    ['Köln', 'koln'],
    ['Saint-Étienne', 'st etienne'],
    ['Sankt Gallen', 'St. Gallen'],
    ['Łódź', 'lodz'],
    ['Tromsø', 'tromso'],
    ['Gießen', 'GIESSEN'],
    ['Ærø', 'aero'],
    ['L’Aquila', "l'aquila"],
    ['New York', 'newyork'],
  ])('%s is %s', (a, b) => expect(normalize(a)).toBe(normalize(b)));
});

describe('rules', () => {
  it('measures along the great circle, with a margin on the line', () => {
    expect(distanceKm(city(1), city(2))).toBeCloseTo(556, 0);
    const at = (km: number): City => ({ ...city(1), lon: km / 111.195 });
    expect(inside(city(1), at(611), 600)).toBe(true);
    expect(inside(city(1), at(614), 600)).toBe(false);
  });

  it('scales the circle with the route', () => {
    const [lisbon, berlin] = [routes[0]!.from, routes[0]!.to];
    expect(routeRadiusKm(distanceKm(lisbon, berlin))).toBeCloseTo(450, -1);
  });

  it('resolves a shared name by the circle, then size', () => {
    expect(resolve(index, 'springfield', city(1), 600)?.id).toBe(6);
    expect(resolve(index, 'springfield', city(3), 450)?.id).toBe(5);
    expect(resolve(index, 'springfield', city(4), 600)?.id).toBe(4);
    expect(resolve(index, 'sprinfield', city(1), 600)).toBeUndefined();
  });

  it('suggests by match, then population, from three letters', () => {
    const ids = (q: string) => suggest(index, q).map((c) => c.id);
    expect(ids('mi')).toEqual([]);
    expect(ids('mid')).toEqual([8, 2]);
    expect(ids('middle')).toEqual([2, 8]);
    expect(ids('東')).toEqual([7]);
  });

  it('finds the fewest cities to type', () => {
    const path = shortestPath(index.cities, city(1), city(3), 600);
    expect(path?.map((c) => c.id)).toEqual([2, 8]);
    expect(shortestPath(index.cities, city(1), city(2), 600)).toEqual([]);
    expect(shortestPath(index.cities, city(1), city(7), 600)).toBeNull();
  });

  it('knows only well-known cities for the best route', () => {
    const cities = buildIndex([
      row(1, 'Start', 0),
      row(2, 'Village', 5, 299_999),
      row(3, 'End', 10),
      row(4, 'Town', 4, 300_000),
      row(5, 'City', 8, 300_000),
    ]).cities;
    const [start, end] = [cities[0]!, cities[2]!];
    expect(shortestPath(cities, start, end, 600)?.map((c) => c.id)).toEqual([
      2,
    ]);
    expect(bestKnownRoute(cities, start, end, 600)?.map((c) => c.id)).toEqual([
      4, 5,
    ]);
  });

  it('has these best counts on the real routes', () => {
    const rows = JSON.parse(
      readFileSync('public/data/cities/core.json', 'utf8'),
    ) as CityRow[];
    const { cities } = buildIndex(rows);
    expect(
      routes.map(
        (r) =>
          bestKnownRoute(
            cities,
            r.from,
            r.to,
            routeRadiusKm(distanceKm(r.from, r.to)),
          )?.length,
      ),
    ).toEqual([6, 5, 5, 5, 5, 5]);
  });

  it('cycles the routes by day, also before the first puzzle', () => {
    const routes = ['a', 'b', 'c'];
    expect(routeFor('2027-01-01', routes)).toBe('a');
    expect(routeFor('2027-01-05', routes)).toBe('b');
    expect(routeFor('2026-12-31', routes)).toBe('c');
    expect(routeFor('2026-12-24', routes)).toBe('b');
  });
});

describe('typing mistakes', () => {
  it.each([
    ['lisbon', 'lisbon', 0],
    ['lisb', 'lisbon', 0],
    ['lisbpn', 'lisbon', 1],
    ['lisbn', 'lisbon', 1],
    ['lissbon', 'lisbon', 1],
    ['libson', 'lisbon', 1],
    ['lsibpn', 'lisbon', 2],
    ['madrid', 'lisbon', 3],
  ])('%s for %s is %i', (q, key, n) => expect(typos(q, key, 2)).toBe(n));

  const ids = (query: string) => suggest(index, query).map((c) => c.id);

  it('offers close names after the true ones, by typos then size', () => {
    expect(ids('Midle')).toEqual([8, 2]);
    expect(ids('Middle')).toEqual([2, 8]);
    expect(ids('Sprinfield')).toEqual([5, 6, 4]);
    expect(ids('pSringfield')).toEqual([5, 6, 4]);
    expect(resolve(index, 'Midle', city(1), 600)).toBeUndefined();
  });

  it('allows one slip in a short name, two in a long one', () => {
    expect(ids('Stxrt')).toEqual([1]);
    expect(ids('Sxxrt')).toEqual([]);
    expect(ids('Sprxngfxeld')).toEqual([5, 6, 4]);
    expect(ids('Enx')).toEqual([]);
  });
});

describe('cities in pieces', () => {
  const core = [row(1, 'Springfield', 1, 900)];
  const files: Record<string, unknown> = {
    '/data/cities/core.json': core,
    '/data/cities/index.json': ['spr', 'ams'],
    '/data/cities/p-spr.json': [
      row(1, 'Springfield', 1, 900, ['Sprigfeld']),
      row(2, 'Springvale', 2),
    ],
    '/data/cities/p-ams.json': [row(3, 'Amsel', 3)],
  };
  const load = async (failing = new Set<string>()) => {
    const asked: string[] = [];
    const cities = await loadCities('/', async <T>(url: string) => {
      asked.push(url.replace('/data/cities/', ''));
      if (failing.delete(url)) throw new Error('offline');
      return files[url] as T;
    });
    return { cities, asked };
  };

  it('fetches a file once and merges it into the same index', async () => {
    const { cities, asked } = await load();
    const { index } = cities;
    const first = cities.load('spri');
    expect(cities.load('spr')).toBe(first);
    await first;
    expect(cities.load('spring')).toBeUndefined();
    expect(cities.load('zzz')).toBeUndefined();
    expect(asked).toEqual(['core.json', 'index.json', 'p-spr.json']);
    expect(cities.version).toBe(1);
    expect(cities.index).toBe(index);
    expect(index.cities.map((c) => c.id)).toEqual([1, 2]);
    // The shard's name is added to the city from the core, once.
    expect(index.byKey.get('sprigfeld')?.map((c) => c.id)).toEqual([1]);
    expect(index.byKey.get('springfield')?.map((c) => c.id)).toEqual([1]);
  });

  it('asks again for a file that failed', async () => {
    const { cities } = await load(new Set(['/data/cities/p-spr.json']));
    await expect(cities.load('spr')).rejects.toThrow('offline');
    expect(cities.version).toBe(0);
    await cities.load('spr');
    expect(cities.index.cities).toHaveLength(2);
  });

  it('looks for a slip in the first letters in other files', () => {
    expect(variants('masel')).toContain('amsel');
    expect(variants('aamsel')).toContain('amsel');
    expect(variants('asmel')).toContain('amsel');
    expect(variants('a')).toEqual(['']);
  });
});

it('holds a miss as tried until the next hop', () => {
  const guess = (id: number, inside: boolean) => ({ city: city(id), inside });
  expect([...triedSinceHop([guess(3, false), guess(2, true)])]).toEqual([]);
  expect([
    ...triedSinceHop([guess(4, false), guess(2, true), guess(3, false)]),
  ]).toEqual([3]);
});
