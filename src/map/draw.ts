import { geoPath, type GeoProjection } from 'd3-geo';
import type { MapView } from '@joewdavies/minigame-kit';
import { mesh, feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import { onArc, SCALE, type Point, type reach } from './geometry';

export type Borders = Topology<{ countries: GeometryCollection }>;
export type Land = { land: Path2D; borders: Path2D };

/** Everything in one picture; places are in the drawing's units. */
export type Scene = {
  marker: Point;
  /** Where its shadow is, while it is in the air. */
  shadow?: Point;
  /** 0 on the ground, 1 at the top of a hop. */
  lift: number;
  /** Height over width: under 1 is squashed. */
  stretch: number;
  trail: Point[];
  /** How many hops of the trail are drawn, such as 2.5. */
  hops: number;
  best: Point[];
  bestHops: number;
  circle: ReturnType<typeof reach> | null;
  /** How firmly the circle is drawn, 0 to 1. */
  circleAlpha: number;
  /** 0 to 1 while rings run out from the marker. */
  ripple?: number;
  miss?: { at: Point; alpha: number };
  goal: Point;
  /** Most important first: those that find no room are left out. */
  names: { name: string; at: Point; kind: 'name' | 'miss'; must?: boolean }[];
};

export function drawLand(topology: Borders, projection: GeoProjection): Land {
  const { countries } = topology.objects;
  const path = geoPath(projection);
  return {
    land: new Path2D(path(feature(topology, countries)) ?? ''),
    borders: new Path2D(
      path(mesh(topology, countries, (a, b) => a !== b)) ?? '',
    ),
  };
}

const MARKER = 9;
const FONT_SIZE = 13;
type Box = [left: number, top: number, right: number, bottom: number];
const overlap = (a: Box, b: Box) =>
  a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

/** Where each name goes, from its dot, in the view the camera is going to. */
export function placeNames(
  names: { at: Point; wide: number; must?: boolean }[],
  dots: Point[],
  width: number,
  height: number,
): (Point | null)[] {
  const taken: Box[] = [];
  return names.map(({ at: [x, y], wide, must }) => {
    // Out of the picture: its name would point at nothing.
    if (x < 0 || y < 0 || x > width || y > height) return null;
    const spots: Point[] = [
      [-wide / 2, -20],
      [-wide / 2, 20],
      [15, 0],
      [-15 - wide, 0],
    ];
    const box = ([dx, dy]: Point): Box => [
      x + dx - 2,
      y + dy - FONT_SIZE / 2 - 2,
      x + dx + wide + 2,
      y + dy + FONT_SIZE / 2 + 2,
    ];
    const within = ([left, top, right, bottom]: Box) =>
      left >= 0 && top >= 0 && right <= width && bottom <= height;
    // Pushed in from the sides as well: a name near an edge still fits.
    const inwards = spots.map(([dx, dy], i): Point =>
      i < 2
        ? [Math.min(width - wide - 4, Math.max(4, x + dx)) - x, dy]
        : [dx, dy],
    );
    const free = (spot: Point) => {
      const b = box(spot);
      return (
        within(b) &&
        !taken.some((other) => overlap(b, other)) &&
        !dots.some(
          ([a, c]) =>
            (a !== x || c !== y) && overlap(b, [a - 8, c - 8, a + 8, c + 8]),
        )
      );
    };
    const spot =
      inwards.find(free) ??
      (must ? inwards.find((s) => within(box(s))) : undefined);
    if (!spot) return null;
    taken.push(box(spot));
    return spot;
  });
}

export function draw(
  context: CanvasRenderingContext2D,
  scene: Scene,
  {
    view,
    target,
    width,
    height,
    ratio,
    land,
    projection,
  }: {
    view: MapView;
    /** Where the camera is going: names are placed for it, so they hold still. */
    target: MapView;
    width: number;
    height: number;
    ratio: number;
    land: Land | null;
    projection: GeoProjection;
  },
) {
  const style = getComputedStyle(context.canvas);
  const colour = (name: string) => style.getPropertyValue(`--hople-${name}`);
  const screen = () => context.setTransform(ratio, 0, 0, ratio, 0, 0);
  const world = () => {
    screen();
    context.transform(view.k, 0, 0, view.k, view.x, view.y);
  };
  const seen = ([x, y]: Point, v = view): Point => [
    v.k * x + v.x,
    v.k * y + v.y,
  ];
  const disc = ([x, y]: Point, r: number) => {
    context.beginPath();
    context.arc(x, y, r, 0, 2 * Math.PI);
  };

  screen();
  context.globalAlpha = 1;
  context.lineCap = context.lineJoin = 'round';
  context.setLineDash([]);
  context.clearRect(0, 0, width, height);

  if (land) {
    world();
    context.fillStyle = colour('sea');
    // The whole globe is a disc of twice the scale.
    disc([0, 0], 2 * SCALE);
    context.fill();
    context.fillStyle = colour('land');
    context.fill(land.land);
    context.strokeStyle = colour('border');
    context.lineWidth = 1 / view.k;
    context.stroke(land.borders);
  }

  if (scene.circle) {
    context.globalAlpha = scene.circleAlpha;
    const outline = () => {
      world();
      context.beginPath();
      geoPath(projection, context)(scene.circle!);
      screen();
    };
    // All but the circle, a shade darker: what is lit can be reached.
    outline();
    context.rect(0, 0, width, height);
    context.fillStyle = colour('dim');
    context.fill('evenodd');
    outline();
    context.strokeStyle = colour('you');
    context.lineWidth = 2.5;
    context.stroke();
    context.globalAlpha = 1;
  }

  screen();
  const route = (stops: Point[], hops: number, stroke: string) => {
    if (stops.length < 2 || hops <= 0) return;
    context.beginPath();
    context.moveTo(...seen(stops[0]!));
    const steps = 20;
    for (let i = 1; i <= Math.min(hops, stops.length - 1) * steps + 1e-6; i++) {
      const leg = Math.ceil(i / steps) - 1;
      context.lineTo(
        ...seen(onArc(stops[leg]!, stops[leg + 1]!, i / steps - leg)),
      );
    }
    context.strokeStyle = colour('halo');
    context.lineWidth = 6;
    context.stroke();
    context.strokeStyle = stroke;
    context.lineWidth = 3;
    context.stroke();
    stops.slice(0, Math.floor(hops + 1e-6) + 1).forEach((stop) => {
      disc(seen(stop), 4);
      context.fillStyle = colour('halo');
      context.fill();
      context.lineWidth = 2.5;
      context.stroke();
    });
  };
  route(scene.best, scene.bestHops, colour('best'));
  if (scene.trail.length === 1) {
    disc(seen(scene.trail[0]!), 4);
    context.fillStyle = colour('you');
    context.fill();
  }
  route(scene.trail, scene.hops, colour('you'));

  // The destination: a target.
  for (const [r, name] of [
    [10, 'halo'],
    [8.5, 'goal'],
    [5.5, 'halo'],
    [3, 'goal'],
  ] as const) {
    disc(seen(scene.goal), r);
    context.fillStyle = colour(name);
    context.fill();
  }

  if (scene.miss) {
    context.globalAlpha = scene.miss.alpha;
    const [x, y] = seen(scene.miss.at);
    for (const [name, wide] of [
      ['halo', 7],
      ['miss', 3],
    ] as const) {
      context.beginPath();
      context.moveTo(x - 5, y - 5);
      context.lineTo(x + 5, y + 5);
      context.moveTo(x + 5, y - 5);
      context.lineTo(x - 5, y + 5);
      context.strokeStyle = colour(name);
      context.lineWidth = wide;
      context.stroke();
    }
    context.globalAlpha = 1;
  }

  if (scene.ripple !== undefined) {
    for (const late of [0, 0.25]) {
      const part = (scene.ripple - late) / (1 - late);
      if (part <= 0 || part >= 1) continue;
      disc(seen(scene.marker), MARKER + 24 * part);
      context.globalAlpha = 1 - part;
      context.strokeStyle = colour('you');
      context.lineWidth = 2.5;
      context.stroke();
    }
    context.globalAlpha = 1;
  }

  // The marker: a ball that grows as it nears the eye.
  if (scene.shadow) {
    const [x, y] = seen(scene.shadow);
    context.beginPath();
    context.ellipse(x, y + 4, MARKER, MARKER / 2, 0, 0, 2 * Math.PI);
    context.fillStyle = colour('shadow');
    context.fill();
  }
  const [x, y] = seen(scene.marker);
  const r = MARKER * (1 + 0.55 * scene.lift);
  const high = r * scene.stretch;
  context.beginPath();
  context.ellipse(
    x,
    y + r - high,
    r / Math.sqrt(scene.stretch),
    high,
    0,
    0,
    2 * Math.PI,
  );
  context.fillStyle = colour('you');
  context.fill();
  context.strokeStyle = colour('halo');
  context.lineWidth = 2.5;
  context.stroke();

  context.font = `600 ${FONT_SIZE}px ${style.fontFamily}`;
  context.textBaseline = 'middle';
  context.strokeStyle = colour('halo');
  context.lineWidth = 4;
  const spots = placeNames(
    scene.names.map(({ name, at, must }) => ({
      at: seen(at, target),
      wide: context.measureText(name).width,
      must,
    })),
    scene.names.map(({ at }) => seen(at, target)),
    width,
    height,
  );
  /** A stop is named once the line has reached it. */
  const same = (a: Point) => (b: Point) => a[0] === b[0] && a[1] === b[1];
  const reached = [
    scene.goal,
    ...scene.trail.slice(0, Math.floor(scene.hops + 1e-6) + 1),
    ...scene.best.slice(0, Math.floor(scene.bestHops + 1e-6) + 1),
    ...(scene.miss ? [scene.miss.at] : []),
  ];
  scene.names.forEach(({ name, at, kind }, i) => {
    const spot = spots[i];
    if (!spot || !reached.some(same(at))) return;
    const [left, top] = seen(at);
    context.globalAlpha = kind === 'miss' ? (scene.miss?.alpha ?? 0) : 1;
    context.fillStyle = colour(kind === 'miss' ? 'miss' : 'text');
    context.strokeText(name, left + spot[0], top + spot[1]);
    context.fillText(name, left + spot[0], top + spot[1]);
  });
  context.globalAlpha = 1;
}
