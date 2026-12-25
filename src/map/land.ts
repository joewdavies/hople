// The land, projected fast enough to follow a moving centre: d3 clips and
// resamples every point, which takes a slow phone too long for each frame.
import { geoDistance, geoInterpolate } from 'd3-geo';
import { feature, mesh } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import { GLOBE, SCALE, type Point } from './geometry';

export type Borders = Topology<{ countries: GeometryCollection }>;
/** Lines as points on a unit sphere (x, y, z), and where each line ends. */
type Lines = { at: Float32Array; ends: number[]; holes: boolean[] };
export type Shapes = { land: Lines; borders: Lines };
export type Land = { land: Path2D; borders: Path2D };

const RAD = Math.PI / 180;
/** The longest piece, in degrees, drawn as a straight line. */
const STEP = 2;

function lines(all: { line: Point[]; hole?: boolean }[]): Lines {
  const at: number[] = [];
  const ends: number[] = [];
  const add = ([lon, lat]: Point) =>
    at.push(
      Math.cos(lat * RAD) * Math.cos(lon * RAD),
      Math.cos(lat * RAD) * Math.sin(lon * RAD),
      Math.sin(lat * RAD),
    );
  for (const { line } of all) {
    line.forEach((point, i) => {
      const before = line[i - 1];
      if (before) {
        const way = geoInterpolate(before, point);
        const pieces = Math.ceil(geoDistance(before, point) / RAD / STEP);
        for (let n = 1; n < pieces; n++) add(way(n / pieces));
      }
      add(point);
    });
    ends.push(at.length / 3);
  }
  return {
    at: Float32Array.from(at),
    ends,
    holes: all.map(({ hole }) => !!hole),
  };
}

/** Fewer points, for a map in motion: at least `gap` degrees apart. */
export function coarse(topology: Borders, gap: number): Borders {
  const { scale, translate } = topology.transform!;
  const arcs = topology.arcs.map((arc) => {
    let [x, y] = [translate[0], translate[1]];
    const points = arc.map(([dx, dy]): Point => {
      x += dx! * scale[0];
      y += dy! * scale[1];
      return [x, y];
    });
    let last = points[0]!;
    return points.filter((point, i) => {
      const near = geoDistance(point, last) < gap * RAD;
      // Both ends stay: other arcs meet there.
      if (near && i > 0 && i < points.length - 1) return false;
      last = point;
      return true;
    });
  });
  return { ...topology, transform: undefined, arcs };
}

/** The countries and the lines between them, once for every centre. */
export function shapesOf(topology: Borders): Shapes {
  const { countries } = topology.objects;
  const polygons = feature(topology, countries).features.flatMap(
    ({ geometry }) =>
      geometry.type === 'Polygon'
        ? [geometry.coordinates]
        : geometry.type === 'MultiPolygon'
          ? geometry.coordinates
          : [],
  );
  return {
    land: lines(
      polygons.flatMap((rings) =>
        rings.map((line, i) => ({ line: line as Point[], hole: i > 0 })),
      ),
    ),
    borders: lines(
      mesh(topology, countries, (a, b) => a !== b).coordinates.map((line) => ({
        line: line as Point[],
      })),
    ),
  };
}

type Pen = Pick<Path2D, 'moveTo' | 'lineTo' | 'arc'>;

/** The same projection as `centred`, for whole lines at once. */
export function trace(
  { at, ends, holes }: Lines,
  [lon, lat]: Point,
  pen: Pen,
  closed: boolean,
) {
  const [sinLon, cosLon] = [Math.sin(lon * RAD), Math.cos(lon * RAD)];
  const [sinLat, cosLat] = [Math.sin(lat * RAD), Math.cos(lat * RAD)];
  let i = 0;
  ends.forEach((end, ring) => {
    /** How often the ring goes around the centre. */
    let turns = 0;
    let [px, py] = [0, 0];
    for (let first = true; i < end; i++, first = false) {
      const [vx, vy, vz] = [at[3 * i]!, at[3 * i + 1]!, at[3 * i + 2]!];
      const flat = vx * cosLon + vy * sinLon;
      const east = vy * cosLon - vx * sinLon;
      const north = vz * cosLat - flat * sinLat;
      const sin = Math.hypot(east, north);
      const angle = Math.atan2(sin, flat * cosLat + vz * sinLat);
      const k = sin > 1e-9 ? (SCALE * angle) / sin : SCALE;
      const [x, y] = [k * east, -k * north];
      if (first) pen.moveTo(x, y);
      else {
        // Past the far side of the world a line goes round the edge of the
        // globe, not straight through the middle.
        if (angle > 2.6 && Math.hypot(x - px, y - py) > SCALE * 0.3) {
          const [r0, r1] = [Math.hypot(px, py), Math.hypot(x, y)];
          const a0 = Math.atan2(py, px);
          let turn = Math.atan2(y, x) - a0;
          if (turn > Math.PI) turn -= 2 * Math.PI;
          if (turn < -Math.PI) turn += 2 * Math.PI;
          for (let n = 1; n < 16; n++) {
            const [r, a] = [r0 + ((r1 - r0) * n) / 16, a0 + (turn * n) / 16];
            pen.lineTo(r * Math.cos(a), r * Math.sin(a));
          }
        }
        pen.lineTo(x, y);
        if (py < 0 !== y < 0 && px - (py * (x - px)) / (y - py) > 0)
          turns += y < 0 ? -1 : 1;
      }
      [px, py] = [x, y];
    }
    // A country on the far side of the world is all but what its line encloses.
    if (closed && turns === (holes[ring] ? 1 : -1)) {
      pen.moveTo(GLOBE, 0);
      pen.arc(0, 0, GLOBE, 0, 2 * Math.PI);
    }
  });
}

export function drawLand(shapes: Shapes, centre: Point): Land {
  const [land, borders] = [new Path2D(), new Path2D()];
  trace(shapes.land, centre, land, true);
  trace(shapes.borders, centre, borders, false);
  return { land, borders };
}
