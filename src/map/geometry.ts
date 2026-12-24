import {
  geoAzimuthalEqualArea,
  geoCircle,
  geoInterpolate,
  type GeoProjection,
} from 'd3-geo';
import type { MapView } from '@joewdavies/minigame-kit';
import { distanceKm, type City } from '../lib/rules';

export type Point = [number, number];
type Size = { width: number; height: number };

/** The drawing's units per radian; far above 1, so d3 keeps its detail. */
export const SCALE = 1000;

/** Equal-area, centred halfway along the route. */
export function routeProjection(from: City, to: City): GeoProjection {
  const [lon, lat] = geoInterpolate(
    [from.lon, from.lat],
    [to.lon, to.lat],
  )(0.5);
  return geoAzimuthalEqualArea()
    .rotate([-lon, -lat])
    .translate([0, 0])
    .scale(SCALE);
}

const equator = (lon: number): City => ({
  id: lon,
  name: '',
  cc: '',
  lat: 0,
  lon,
});
/** Measured with the rule's own distance, so the picture has the same Earth. */
const KM_PER_DEGREE = distanceKm(equator(0), equator(1));

/** The true circle on the globe around a city. */
export const reach = (city: City, radiusKm: number) =>
  geoCircle()
    .center([city.lon, city.lat])
    .radius(radiusKm / KM_PER_DEGREE)
    .precision(4)();

export const radians = (km: number) => (km / KM_PER_DEGREE) * (Math.PI / 180);

/** The view that shows all the points, as large as it can. */
export function fit(
  points: Point[],
  { width, height }: Size,
  pad = 16,
): MapView {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const [left, right] = [Math.min(...xs), Math.max(...xs)];
  const [top, bottom] = [Math.min(...ys), Math.max(...ys)];
  // More room above and to the right, where the names go.
  const [above, after] = [2 * pad, 4.5 * pad];
  const wide = Math.max(1, width - pad - after);
  const high = Math.max(1, height - above - pad);
  const k = Math.min(
    wide / Math.max(1, right - left),
    high / Math.max(1, bottom - top),
  );
  return {
    k,
    x: pad + wide / 2 - (k * (left + right)) / 2,
    y: above + high / 2 - (k * (top + bottom)) / 2,
  };
}

export const mix = (a: Point, b: Point, t: number): Point => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
];

/** Between two views, `t` from 0 to 1, zooming at an even pace. */
export function viewBetween(
  a: MapView,
  b: MapView,
  t: number,
  { width, height }: Size,
): MapView {
  const middle = (v: MapView): Point => [
    (width / 2 - v.x) / v.k,
    (height / 2 - v.y) / v.k,
  ];
  const k = a.k * (b.k / a.k) ** t;
  const [x, y] = mix(middle(a), middle(b), t);
  return { k, x: width / 2 - k * x, y: height / 2 - k * y };
}

/** `t` of the way along the hop from a to b, an arc that bends upwards. */
export function onArc(a: Point, b: Point, t: number): Point {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const up = dx < 0 ? 1 : -1;
  const bend: Point = [
    (a[0] + b[0]) / 2 - dy * up * 0.32,
    (a[1] + b[1]) / 2 + dx * up * 0.32,
  ];
  return mix(mix(a, bend, t), mix(bend, b, t), t);
}
