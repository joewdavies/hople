import { geoContains, geoInterpolate } from 'd3-geo';
import { describe, expect, it } from 'vitest';
import { placeNames } from '../../src/map/draw';
import {
  fit,
  reach,
  routeProjection,
  viewBetween,
  type Point,
} from '../../src/map/geometry';
import { rest, stepsBetween, type Facts } from '../../src/map/steps';
import { distanceKm, type City } from '../../src/lib/rules';

const city = (name: string, lon: number, lat: number): City => ({
  id: name,
  name,
  cc: '',
  lat,
  lon,
});
const lisbon = city('Lisbon', -9.15, 38.73);
const madrid = city('Madrid', -3.7, 40.42);
const berlin = city('Berlin', 13.41, 52.52);
const tokyo = city('Tokyo', 139.69, 35.69);
const suva = city('Suva', 178.44, -18.14);
const apia = city('Apia', -171.76, -13.83);
const size = { width: 336, height: 160 };
const facts: Facts = {
  from: lisbon,
  to: berlin,
  path: [],
  radiusKm: 600,
  status: 'playing',
};

/** The place `km` from a city, towards another. */
const towards = (a: City, b: City, km: number) =>
  geoInterpolate(
    [a.lon, a.lat],
    [b.lon, b.lat],
  )(km / distanceKm(a, b)) as Point;

describe('the circle', () => {
  it.each([
    [lisbon, berlin],
    [suva, apia],
    [berlin, tokyo],
  ])('has the radius of the rule', (a, b) => {
    const circle = reach(a, 600);
    expect(geoContains(circle, towards(a, b, 595))).toBe(true);
    expect(geoContains(circle, towards(a, b, 605))).toBe(false);
  });

  it('stays whole across the 180° meridian', () => {
    const { frame } = rest(
      { ...facts, from: suva, to: apia },
      routeProjection(suva, apia),
    );
    const { k } = fit(frame, size);
    // Under 2,500 km across: nothing is drawn on the far side of the world.
    expect(size.width / k).toBeLessThan(900);
  });
});

describe('the camera', () => {
  it('keeps circle, destination and a missed city in the picture', () => {
    const projection = routeProjection(lisbon, berlin);
    const missed = { ...facts, path: [{ city: tokyo, inside: false }] };
    const [out, back] = stepsBetween(facts, missed, projection);
    const at = projection([tokyo.lon, tokyo.lat]) as Point;
    expect(out!.frame).toContainEqual(at);
    expect(back!.frame).not.toContainEqual(at);
    const view = fit(out!.frame, size);
    for (const [x, y] of out!.frame) {
      expect(view.k * x + view.x).toBeGreaterThan(15);
      expect(view.k * x + view.x).toBeLessThan(size.width - 15);
      expect(view.k * y + view.y).toBeGreaterThan(15);
      expect(view.k * y + view.y).toBeLessThan(size.height - 15);
    }
  });

  it('starts and ends exactly at its views', () => {
    const a = { k: 1, x: 10, y: 20 };
    const b = { k: 4, x: -50, y: 7 };
    for (const [t, view] of [
      [0, a],
      [1, b],
    ] as const) {
      const got = viewBetween(a, b, t, size);
      expect(got.k).toBeCloseTo(view.k);
      expect(got.x).toBeCloseTo(view.x);
      expect(got.y).toBeCloseTo(view.y);
    }
  });
});

describe('the steps', () => {
  const projection = routeProjection(lisbon, berlin);
  const hopped = { ...facts, path: [{ city: madrid, inside: true }] };

  it('hops in under a second and ends as the map at rest', () => {
    const steps = stepsBetween(facts, hopped, projection);
    expect(steps).toHaveLength(1);
    expect(steps[0]!.ms).toBeLessThan(1000);
    const [x, y] = steps[0]!.scene(1).marker;
    const still = rest(hopped, projection).scene.marker;
    expect(x).toBeCloseTo(still[0]);
    expect(y).toBeCloseTo(still[1]);
  });

  it('brings the marker back after a miss', () => {
    const missed = { ...facts, path: [{ city: tokyo, inside: false }] };
    const steps = stepsBetween(facts, missed, projection);
    const home = rest(facts, projection).scene.marker;
    expect(steps[0]!.scene(0.55).marker).not.toEqual(home);
    expect(steps[1]!.scene(1).marker).toEqual(home);
  });

  it('plays the last hop and the replay after a win', () => {
    const won = { ...hopped, status: 'won' as const };
    expect(stepsBetween(facts, won, projection)).toHaveLength(4);
  });

  it('plays nothing for a restored round', () => {
    expect(stepsBetween(null, hopped, projection)).toEqual([]);
    expect(stepsBetween(hopped, hopped, projection)).toEqual([]);
  });

  it('names a city visited twice once', () => {
    const back = {
      ...facts,
      path: [madrid, lisbon, madrid].map((c) => ({ city: c, inside: true })),
    };
    const names = rest(back, projection).scene.names.map((n) => n.name);
    expect(names).toEqual(['Berlin', 'Madrid', 'Lisbon']);
  });
});

it('places names inside the picture and apart, or leaves them out', () => {
  const names = [
    { at: [330, 5] as Point, wide: 80, must: true },
    { at: [100, 80] as Point, wide: 60 },
    { at: [102, 81] as Point, wide: 60 },
    { at: [-40, 80] as Point, wide: 60 },
  ];
  const spots = placeNames(
    names,
    names.map((n) => n.at),
    size.width,
    size.height,
  );
  expect(330 + spots[0]![0] + 80).toBeLessThanOrEqual(size.width);
  expect(spots[0]![1]).toBeGreaterThan(0);
  expect(spots[1]).not.toEqual(spots[2]);
  expect(spots[3]).toBeNull();
});
