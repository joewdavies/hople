// Distance, a grid to find neighbours, and which country polygon holds a point.
const RAD = Math.PI / 180;

export type Point = { lat: number; lon: number };

export function km(a: Point, b: Point) {
  const h =
    Math.sin(((b.lat - a.lat) * RAD) / 2) ** 2 +
    Math.cos(a.lat * RAD) *
      Math.cos(b.lat * RAD) *
      Math.sin(((b.lon - a.lon) * RAD) / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
}

const CELL = 0.5;
const cell = (lat: number, lon: number) =>
  `${Math.floor(lat / CELL)},${((Math.floor(lon / CELL) % 720) + 720) % 720}`;

export class Grid<T extends Point> {
  cells = new Map<string, T[]>();
  add(item: T) {
    const key = cell(item.lat, item.lon);
    const list = this.cells.get(key);
    if (list) list.push(item);
    else this.cells.set(key, [item]);
  }
  /** Items within `radius` km, nearest first. */
  near(at: Point, radius: number): T[] {
    const rows = Math.ceil(radius / 111 / CELL);
    const cos = Math.max(0.05, Math.cos(at.lat * RAD));
    const cols = Math.min(359, Math.ceil(radius / (111 * cos) / CELL));
    const found: [number, T][] = [];
    for (let y = -rows; y <= rows; y++)
      for (let x = -cols; x <= cols; x++)
        for (const item of this.cells.get(cell(at.lat + y * CELL, at.lon + x * CELL)) ?? []) {
          const d = km(at, item);
          if (d <= radius) found.push([d, item]);
        }
    return found.sort((a, b) => a[0] - b[0]).map((f) => f[1]);
  }
}

type Ring = [number, number][];
type Part = { cc: string; rings: Ring[]; box: [number, number, number, number] };

/** The countries of a GeoJSON; `code` gives a feature's, or null to leave it out. */
export function countries(geojson: any, code: (properties: any) => string | null) {
  const parts: Part[] = [];
  for (const { properties, geometry } of geojson.features) {
    const cc = code(properties);
    if (!cc) continue;
    const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
    for (const rings of polygons as Ring[][]) {
      const box: Part['box'] = [180, 90, -180, -90];
      for (const [x, y] of rings[0]!) {
        box[0] = Math.min(box[0], x);
        box[1] = Math.min(box[1], y);
        box[2] = Math.max(box[2], x);
        box[3] = Math.max(box[3], y);
      }
      parts.push({ cc, rings, box });
    }
  }
  // Parts by 5° square.
  const squares = new Map<string, Part[]>();
  for (const part of parts)
    for (let x = Math.floor(part.box[0] / 5); x <= Math.floor(part.box[2] / 5); x++)
      for (let y = Math.floor(part.box[1] / 5); y <= Math.floor(part.box[3] / 5); y++) {
        const key = `${x},${y}`;
        if (!squares.get(key)?.push(part)) squares.set(key, [part]);
      }
  const byCode = Map.groupBy(parts, (p) => p.cc);

  function holds({ rings, box }: Part, x: number, y: number) {
    if (x < box[0] || x > box[2] || y < box[1] || y > box[3]) return false;
    let inside = false;
    for (const ring of rings)
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [ax, ay] = ring[i]!;
        const [bx, by] = ring[j]!;
        if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
      }
    return inside;
  }

  return {
    codes: new Set(byCode.keys()),
    at: ({ lat, lon }: Point) =>
      squares.get(`${Math.floor(lon / 5)},${Math.floor(lat / 5)}`)?.find((p) => holds(p, lon, lat))
        ?.cc,
    /** Whether the point is within `radius` km of the border of country `cc`. */
    within({ lat, lon }: Point, cc: string, radius: number) {
      const dy = radius / 111.2;
      const scale = Math.max(0.05, Math.cos(lat * RAD));
      const dx = dy / scale;
      for (const { rings, box } of byCode.get(cc) ?? []) {
        if (lon < box[0] - dx || lon > box[2] + dx || lat < box[1] - dy || lat > box[3] + dy)
          continue;
        for (const ring of rings)
          for (let i = 1; i < ring.length; i++) {
            // Flat around the point: good enough over a few kilometres.
            const ax = (ring[i - 1]![0] - lon) * scale;
            const ay = ring[i - 1]![1] - lat;
            const vx = (ring[i]![0] - lon) * scale - ax;
            const vy = ring[i]![1] - lat - ay;
            const t = Math.max(0, Math.min(1, -(ax * vx + ay * vy) / (vx * vx + vy * vy || 1)));
            if (Math.hypot(ax + t * vx, ay + t * vy) <= dy) return true;
          }
      }
      return false;
    },
  };
}
