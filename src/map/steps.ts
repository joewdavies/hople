import { geoInterpolate } from 'd3-geo';
import type { City } from '../lib/rules';
import type { Scene } from './draw';
import {
  centred,
  middle,
  mix,
  onArc,
  place,
  radians,
  reach,
  SCALE,
  type Point,
} from './geometry';
import type { RouteMapProps } from './RouteMap';
import { mapDurations } from './tokens';

export type Facts = Pick<
  RouteMapProps,
  'from' | 'to' | 'path' | 'radiusKm' | 'status' | 'showBest'
>;

/** A piece of animation: what to show at `p` (0 to 1), and what to frame. */
export type Step = {
  ms: number;
  frame: Point[];
  scene: (p: number) => Scene;
};

const clamp = (p: number) => Math.min(1, Math.max(0, p));
/** How far `p` is through the part from a to b. */
const part = (p: number, a: number, b: number) => clamp((p - a) / (b - a));
const easeOut = (p: number) => 1 - (1 - p) ** 3;
export const easeInOut = (p: number) =>
  p < 0.5 ? 4 * p ** 3 : 1 - (2 - 2 * p) ** 3 / 2;
/** 1 falling to 0, swinging past it and back. */
const spring = (p: number) => Math.exp(-5 * p) * Math.cos(4 * Math.PI * p);

export const hereIn = ({ from, path }: Pick<Facts, 'from' | 'path'>) =>
  path.findLast((g) => g.inside)?.city ?? from;

/** Every place the marker has stood, in order. */
const stopsOf = ({ from, to, path, status }: Facts): City[] => [
  from,
  ...path.filter((g) => g.inside).map((g) => g.city),
  ...(status === 'won' ? [to] : []),
];

/** The middle of the map: where the player is, then the middle of the route. */
export const centreOf = (facts: Facts): Point =>
  facts.status === 'playing'
    ? place(hereIn(facts))
    : middle(facts.from, facts.to);

/** The map at rest. */
export function rest(
  facts: Facts,
  centre = centreOf(facts),
): { scene: Scene; frame: Point[] } {
  const projection = centred(centre);
  const { from, to, status, showBest, radiusKm } = facts;
  const at = (c: City) => projection([c.lon, c.lat]) as Point;
  const stops = stopsOf(facts);
  const trail = stops.map(at);
  const here = stops.at(-1)!;
  const best = showBest ? [from, ...showBest, to].map(at) : [];
  const over = status !== 'playing';
  const circle = over ? null : reach(here, radiusKm);
  const goal = at(to);
  // By name and place, so that a city visited twice is named once.
  const named = new Map(
    [to, here, from, ...stops.toReversed(), ...(showBest ?? [])].map((c) => [
      c.id,
      c,
    ]),
  );
  return {
    scene: {
      centre,
      projection,
      marker: at(here),
      lift: 0,
      stretch: 1,
      trail,
      hops: trail.length - 1,
      best,
      bestHops: best.length - 1,
      circle,
      circleAlpha: 1,
      goal,
      names: [...named.values()].map((c) => ({
        name: c.name,
        at: at(c),
        kind: 'name',
        must: c.id === to.id || c.id === here.id,
      })),
    },
    frame: circle
      ? [
          ...circle.coordinates[0]!.map((p) => projection(p as Point) as Point),
          goal,
        ]
      : [...trail, ...best, goal],
  };
}

/** Marker and trail `t` of the way through one hop of a scene's trail. */
function flying(scene: Scene, leg: number, t: number): Partial<Scene> {
  const [a, b] = [scene.trail[leg]!, scene.trail[leg + 1]!];
  return {
    marker: onArc(a, b, t),
    shadow: mix(a, b, t),
    lift: Math.sin(Math.PI * t),
    stretch: 1 + 0.12 * Math.sin(Math.PI * t),
    hops: leg + t,
  };
}

/** The round while the map's centre moves from one place to another. */
function rolling(facts: Facts, from: Point, to: Point) {
  const way = geoInterpolate(from, to);
  const settled = rest(facts, to).scene.names;
  return (t: number): Scene => {
    const { scene } = rest(facts, way(t));
    const names = scene.names.map((n, i) => ({
      ...n,
      settled: settled[i]!.at,
    }));
    return { ...scene, names, rolling: true };
  };
}

/** What plays between two states of the round, one after the other. */
export function stepsBetween(before: Facts | null, now: Facts): Step[] {
  if (!before) return [];
  const { scene: end, frame } = rest(now);
  const [start, finish] = [centreOf(before), centreOf(now)];
  const guess = now.path[before.path.length];

  if (guess && !guess.inside) {
    const at = end.projection(place(guess.city)) as Point;
    const [dx, dy] = [at[0] - end.marker[0], at[1] - end.marker[1]];
    // As far as four fifths of the way to the circle, never out of it.
    const pull =
      (0.8 * SCALE * radians(now.radiusKm)) / (Math.hypot(dx, dy) || 1);
    const scene = (alpha: number, by: number): Scene => ({
      ...end,
      marker: [end.marker[0] + dx * pull * by, end.marker[1] + dy * pull * by],
      shadow: end.marker,
      miss: { at, alpha },
      names: [
        { name: guess.city.name, at, kind: 'miss', must: true },
        ...end.names.filter((n) => n.name !== guess.city.name),
      ],
    });
    return [
      {
        ms: mapDurations.missOut,
        frame: [...frame, at],
        scene: (p) =>
          scene(
            part(p, 0.05, 0.25),
            p < 0.6
              ? easeOut(part(p, 0.2, 0.55)) +
                  0.05 * Math.sin(p * 90) * part(p, 0.4, 0.5)
              : spring(part(p, 0.6, 1)),
          ),
      },
      {
        ms: mapDurations.missBack,
        frame,
        scene: (p) => scene(1 - part(p, 0, 0.6), 0),
      },
    ];
  }

  const giveUp = rolling(now, start, finish);
  // The good route, drawn once the player's own has played.
  const drawBest: Step = {
    ms: mapDurations.best,
    frame,
    scene: (p) => ({
      ...(guess || p >= 0.3 ? end : giveUp(easeInOut(part(p, 0, 0.3)))),
      bestHops: (end.best.length - 1) * easeInOut(part(p, 0.3, 1)),
    }),
  };
  const steps: Step[] = [];
  if (guess) {
    // The round as it stood when the typed city was reached, won or not.
    const reached: Facts = { ...now, status: 'playing' };
    const typed = rest(reached);
    const roll = rolling(reached, start, centreOf(reached));
    const leg = typed.scene.trail.length - 2;
    steps.push({
      ms: mapDurations.hop,
      frame: typed.frame,
      scene: (p) => {
        const t = part(p, 0.14, 0.7);
        const landed = part(p, 0.7, 1);
        const opening = p > 0.55;
        const size = opening
          ? easeOut(part(p, 0.55, 1))
          : 1 - easeInOut(part(p, 0, 0.4));
        const scene = roll(easeInOut(part(p, 0.1, 0.9)));
        return {
          ...scene,
          bestHops: 0,
          ...flying(scene, leg, t),
          ...(t === 0 && {
            stretch: 1 - 0.35 * Math.sin(Math.PI * (p / 0.14)),
          }),
          ...(landed > 0 && {
            stretch: 1 - 0.4 * spring(landed),
            ripple: landed,
          }),
          circle: reach(
            hereIn(opening ? now : before),
            now.radiusKm * Math.max(0.01, size),
          ),
        };
      },
    });
    if (now.status === 'won') {
      const last = rolling(now, centreOf(reached), finish);
      steps.push({
        ms: mapDurations.hop,
        frame,
        scene: (p) => {
          const landed = part(p, 0.75, 1);
          const scene = last(easeInOut(part(p, 0.05, 0.95)));
          return {
            ...scene,
            bestHops: 0,
            ...flying(scene, scene.trail.length - 2, part(p, 0.1, 0.75)),
            ...(landed > 0 && {
              stretch: 1 - 0.4 * spring(landed),
              ripple: landed,
            }),
            circle: typed.scene.circle,
            circleAlpha: 1 - part(p, 0.3, 1),
          };
        },
      });
      const legs = end.trail.length - 1;
      steps.push({
        ms: Math.min(mapDurations.replayMax, legs * mapDurations.replayHop),
        frame,
        scene: (p) => {
          const leg = Math.min(legs - 1, Math.floor(p * legs));
          return { ...end, bestHops: 0, ...flying(end, leg, p * legs - leg) };
        },
      });
      if (end.best.length) steps.push(drawBest);
    }
  } else if (end.best.length && now.showBest !== before.showBest) {
    steps.push(drawBest);
  }
  if (now.status !== 'playing' && steps.length)
    steps.push({
      ms: mapDurations.hold,
      frame,
      scene: (p) => ({
        ...end,
        ...(now.status === 'won' && {
          stretch: 1 - 0.4 * spring(p),
          ripple: p,
        }),
      }),
    });
  return steps;
}
