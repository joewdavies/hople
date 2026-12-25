import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { geoContains } from 'd3-geo';
import { feature } from 'topojson-client';
import { centred, GLOBE, type Point } from '../../src/map/geometry';
import { shapesOf, trace, type Borders } from '../../src/map/land';

const borders: Borders = JSON.parse(
  readFileSync('public/data/borders.json', 'utf8'),
);
const shapes = shapesOf(borders);
const countries = feature(borders, borders.objects.countries);

/** Places all over the world, but not by a coast: there either answer will do. */
const truth: { at: Point; land: boolean }[] = [];
for (let lat = -78; lat <= 80; lat += 10.1)
  for (let lon = -179; lon < 180; lon += 10.3) {
    const near = [
      [0, 0],
      [0.7, 0],
      [-0.7, 0],
      [0, 0.7],
      [0, -0.7],
    ].map(([a, b]) => geoContains(countries, [lon + a!, lat + b!]));
    if (new Set(near).size === 1)
      truth.push({ at: [lon, lat], land: near[0]! });
  }

/** Whether a point is filled, by the even-odd rule the map uses. */
function filled(rings: Point[][], [x, y]: Point) {
  let odd = false;
  for (const ring of rings)
    ring.forEach(([ax, ay], i) => {
      const [bx, by] = ring[(i + 1) % ring.length]!;
      if (ay > y !== by > y && x < ax + ((y - ay) * (bx - ax)) / (by - ay))
        odd = !odd;
    });
  return odd;
}

// The far sides of Santiago and Lima are inside China and near Vietnam; that of
// Madrid is in New Zealand.
it.each([
  ['Lisbon', [-9.15, 38.73]],
  ['Santiago', [-70.65, -33.44]],
  ['Lima', [-77.03, -12.05]],
  ['Madrid', [-3.7, 40.42]],
  ['Sydney', [151.2, -33.87]],
  ['Suva', [178.44, -18.14]],
] as [string, Point][])(
  'land is land, seen from %s',
  (_, centre) => {
    const rings: Point[][] = [];
    trace(
      shapes.land,
      centre,
      {
        moveTo: (x, y) => void rings.push([[x, y]]),
        lineTo: (x, y) => void rings.at(-1)!.push([x, y]),
        arc: () =>
          void rings.push(
            Array.from({ length: 360 }, (_, i) => [
              GLOBE * Math.cos((i * Math.PI) / 180),
              GLOBE * Math.sin((i * Math.PI) / 180),
            ]),
          ),
      },
      true,
    );
    const projection = centred(centre);
    const wrong = truth.filter(
      ({ at, land }) => filled(rings, projection(at) as Point) !== land,
    );
    expect(truth.length).toBeGreaterThan(400);
    expect(wrong).toEqual([]);
  },
  60_000,
);
