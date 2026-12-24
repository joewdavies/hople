import { geoPath, type GeoProjection } from 'd3-geo';
import type { MapView } from '@joewdavies/minigame-kit';
import { mesh, feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import { BUTTONS, onArc, SCALE, type Point, type reach } from './geometry';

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

/** Each name sits above and to the right of its point, or is left out. */
export function placeNames(
  names: { at: Point; wide: number; must?: boolean }[],
  width: number,
  height: number,
): (Point | null)[] {
  const spot: Point = [6, -13];
  const taken: Box[] = [[width - BUTTONS.width, 0, width, BUTTONS.height]];
  return names.map(({ at: [x, y], wide, must }) => {
    // Out of the picture: its name would point at nothing.
    if (x < 0 || y < 0 || x > width || y > height) return null;
    const box: Box = [
      x + spot[0] - 2,
      y + spot[1] - FONT_SIZE / 2 - 2,
      x + spot[0] + wide + 2,
      y + spot[1] + FONT_SIZE / 2 + 2,
    ];
    const room =
      box[2] <= width &&
      box[1] >= 0 &&
      !taken.some((other) => overlap(box, other));
    if (!room && !must) return null;
    taken.push(box);
    return spot;
  });
}

/** Sea, land and borders, under everything that moves. */
export function paintLand(
  context: CanvasRenderingContext2D,
  land: Land,
  view: MapView,
  style: CSSStyleDeclaration,
) {
  const colour = (name: string) => style.getPropertyValue(`--hople-${name}`);
  context.transform(view.k, 0, 0, view.k, view.x, view.y);
  context.fillStyle = colour('sea');
  // The whole globe is a disc of twice the scale.
  context.beginPath();
  context.arc(0, 0, 2 * SCALE, 0, 2 * Math.PI);
  context.fill();
  context.fillStyle = colour('land');
  context.fill(land.land);
  context.strokeStyle = colour('border');
  context.lineWidth = 1 / view.k;
  context.lineJoin = 'round';
  context.stroke(land.borders);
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
    projection,
  }: {
    view: MapView;
    /** Names are placed for this view: where the camera goes, so they hold still. */
    target: MapView;
    width: number;
    height: number;
    ratio: number;
    projection: GeoProjection;
  },
) {
  const style = getComputedStyle(context.canvas);
  const colour = (name: string) => style.getPropertyValue(`--hople-${name}`);
  const screen = () => context.setTransform(ratio, 0, 0, ratio, 0, 0);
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

  if (scene.circle) {
    context.globalAlpha = scene.circleAlpha;
    const outline = () => {
      screen();
      context.transform(view.k, 0, 0, view.k, view.x, view.y);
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
  const same = (a: Point) => (b: Point) => a[0] === b[0] && a[1] === b[1];
  // The best route is wider where the player went the same way, so that it
  // shows on either side of their line; elsewhere it is an ordinary line.
  const walked = (a: Point, b?: Point) =>
    scene.trail.some((from, i) => {
      if (!b) return same(from)(a);
      const to = scene.trail[i + 1];
      return (
        !!to &&
        ((same(from)(a) && same(to)(b)) || (same(from)(b) && same(to)(a)))
      );
    });
  const route = (
    stops: Point[],
    hops: number,
    stroke: string,
    halo: boolean,
    shared: (a: Point, b?: Point) => boolean,
  ) => {
    if (stops.length < 2 || hops <= 0) return;
    const steps = 20;
    const drawn = Math.min(hops, stops.length - 1);
    for (let leg = 0; leg < drawn; leg++) {
      const [a, b] = [stops[leg]!, stops[leg + 1]!];
      const wide = shared(a, b) ? 9 : 3;
      context.beginPath();
      context.moveTo(...seen(a));
      const to = Math.min(1, drawn - leg) * steps;
      for (let i = 1; i <= to + 1e-6; i++)
        context.lineTo(...seen(onArc(a, b, i / steps)));
      context.strokeStyle = halo ? colour('halo') : stroke;
      context.lineWidth = halo ? wide + 3 : wide;
      context.stroke();
    }
    if (halo) return;
    stops.slice(0, Math.floor(hops + 1e-6) + 1).forEach((stop) => {
      disc(seen(stop), shared(stop) ? 6 : 4);
      context.fillStyle = colour('halo');
      context.fill();
      context.strokeStyle = stroke;
      context.lineWidth = 2.5;
      context.stroke();
    });
  };
  // Both halos go under both lines, so that no white parts the two where they
  // agree.
  for (const halo of [true, false]) {
    route(scene.best, scene.bestHops, colour('best'), halo, walked);
    route(scene.trail, scene.hops, colour('you'), halo, () => false);
  }
  if (scene.trail.length === 1) {
    disc(seen(scene.trail[0]!), 4);
    context.fillStyle = colour('you');
    context.fill();
  }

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
    width,
    height,
  );
  /** A stop is named once the line has reached it. */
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
