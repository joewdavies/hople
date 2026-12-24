import { geoContains, geoInterpolate } from 'd3-geo';
import { describe, expect, it } from 'vitest';
import { placeNames } from '../../src/map/draw';
import {
  BUTTONS,
  clampView,
  fit,
  reach,
  routeProjection,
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

  it('leaves the buttons room beside the destination', () => {
    const projection = routeProjection(lisbon, berlin);
    const { frame, scene } = rest(facts, projection);
    const view = fit(frame, size);
    // The name of a destination, some 60 pixels, ends before them.
    expect(view.k * scene.goal[0] + view.x + 66).toBeLessThanOrEqual(
      size.width - BUTTONS.width,
    );
  });

  it('never loses the globe', () => {
    const view = clampView({ k: 0.1, x: 9999, y: -9999 }, 336, 160);
    expect(view).toEqual({ k: 0.1, x: 168 + 200, y: 80 - 200 });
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

it('puts names above and right of their points, or leaves them out', () => {
  const names = [
    { at: [30, 40] as Point, wide: 60 },
    { at: [32, 41] as Point, wide: 60 },
    { at: [-40, 80] as Point, wide: 60 },
    { at: [250, 80] as Point, wide: 60 },
  ];
  const [first, crowded, outside, underButtons] = placeNames(
    names,
    size.width,
    size.height,
  );
  expect(first![0]).toBeGreaterThan(0);
  expect(first![1]).toBeLessThan(0);
  expect(crowded).toBeNull();
  expect(outside).toBeNull();
  expect(underButtons).toBeNull();
});
