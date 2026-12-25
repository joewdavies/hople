import {
  Box,
  Group,
  Text,
  useComputedColorScheme,
  VisuallyHidden,
} from '@mantine/core';
import {
  directionName,
  GameMap,
  getCompassDirection,
  useLanguage,
  type MapPainter,
} from '@joewdavies/minigame-kit';
import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { City } from '../lib/rules';
import { draw, paintLand } from './draw';
import { coarse, drawLand, shapesOf, type Borders } from './land';
import { clampView, fit, ZOOM, type Point } from './geometry';
import { hereIn, rest, stepsBetween, type Facts, type Step } from './steps';
import './map.css';
import './tokens.css';

export type Guess = { city: City; inside: boolean };

export type RouteMapProps = {
  from: City;
  to: City;
  /** Every city typed, in order. The marker is at the last one inside. */
  path: Guess[];
  radiusKm: number;
  /** When `won`, the marker hops the last leg to `to` by itself. */
  status: 'playing' | 'won' | 'lost';
  /** A good route to draw after giving up (the cities between the ends). */
  showBest?: City[];
  /** Call once the last animation of a finished round is over. */
  onRevealDone: () => void;
  /** The result is on the page, above the map. */
  revealed: boolean;
  /** The practice round in Help: no legend. */
  practice?: boolean;
};

/** The height left by an on-screen keyboard, which `dvh` ignores on iPhones. */
function useVisibleHeight() {
  const read = () => {
    const seen = window.visualViewport;
    // Pinching the page is not a keyboard.
    return seen ? Math.round(seen.height * seen.scale) : window.innerHeight;
  };
  const [height, setHeight] = useState(read);
  useEffect(() => {
    const seen = window.visualViewport;
    const update = () => setHeight(read());
    seen?.addEventListener('resize', update);
    return () => seen?.removeEventListener('resize', update);
  }, []);
  return height;
}

/** The kit's map, which this one frames anew on every guess. */
export function RouteMap(props: RouteMapProps) {
  const { from, to, path, radiusKm, status, showBest, onRevealDone, revealed } =
    props;
  const { t } = useLanguage();
  const scheme = useComputedColorScheme('light');
  const visibleHeight = useVisibleHeight();
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [borders, setBorders] = useState<Borders | null>(null);
  const facts = useMemo<Facts>(
    () => ({ from, to, path, radiusKm, status, showBest }),
    [from, to, path, radiusKm, status, showBest],
  );
  const still = useMemo(() => rest(facts), [facts]);
  const { projection } = still.scene;
  // One object for every centre, or the kit would jump instead of moving.
  const current = useRef(projection);
  useLayoutEffect(() => {
    current.current = projection;
  });
  const steady = useMemo(
    () =>
      Object.assign((at: Point) => current.current(at), {
        invert: (at: Point) => current.current.invert!(at),
      }),
    [],
  );
  const shapes = useMemo(() => borders && shapesOf(borders), [borders]);
  const light = useMemo(
    () => borders && shapesOf(coarse(borders, 0.4)),
    [borders],
  );
  /** What the camera shows. */
  const [aim, setAim] = useState(still.frame);
  const view = fit(aim, size);
  // A hair apart after each guess: only a new home brings a moved map back.
  const home = { ...view, x: view.x + path.length * 1e-6 };

  const shown = useRef<Facts | null>(null);
  /** What is playing: the steps left, and when the first began. */
  const run = useRef<{ steps: Step[]; start: number }>({ steps: [], start: 0 });
  const done = useRef(onRevealDone);
  useLayoutEffect(() => {
    done.current = onRevealDone;
  });

  // The borders. If they fail to load, the next guess asks again.
  useEffect(() => {
    if (borders) return;
    const stop = new AbortController();
    fetch(`${import.meta.env.BASE_URL}data/borders.json`, {
      signal: stop.signal,
    })
      .then((response) => {
        if (!response.ok) throw new Error(String(response.status));
        return response.json() as Promise<Borders>;
      })
      .then(setBorders)
      .catch(() => {});
    return () => stop.abort();
  }, [path.length, borders]);

  const land = useRef<ReturnType<typeof drawLand> | null>(null);
  useLayoutEffect(
    () => () => {
      land.current = null;
    },
    [shapes, still.scene.centre],
  );
  const paint = useCallback<MapPainter>(
    (context, frame) => {
      if (!shapes) return;
      // Kept until the centre moves.
      land.current ??= drawLand(shapes, still.scene.centre);
      paintLand(
        context,
        land.current,
        frame.view,
        getComputedStyle(box.current!),
      );
    },
    // The colours are read anew when the scheme changes.
    [shapes, still.scene.centre, scheme],
  );

  /** Draws the round as it is now, and goes on while something plays. */
  const over = useCallback<MapPainter>(
    (context, frame) => {
      if (shown.current !== facts) {
        let steps = stepsBetween(shown.current, facts);
        // Without motion a missed city still shows for a moment, standing still.
        if (matchMedia('(prefers-reduced-motion: reduce)').matches)
          steps = steps
            .slice(0, 1)
            .filter((step) => step.scene(0.5).miss)
            .map((step) => ({ ...step, scene: () => step.scene(1) }));
        // A new guess takes over from whatever is playing.
        shown.current = facts;
        run.current = { steps, start: frame.now };
        setAim((steps[0] ?? still).frame);
      }
      const playing = run.current;
      const { steps } = playing;
      while (steps[0] && frame.now - playing.start >= steps[0].ms) {
        playing.start += steps.shift()!.ms;
        setAim((steps[0] ?? still).frame);
      }
      const step = steps[0];
      const scene =
        step?.scene((frame.now - playing.start) / step.ms) ?? still.scene;
      if (scene.rolling && light) {
        context.save();
        paintLand(
          context,
          drawLand(light, scene.centre),
          frame.view,
          getComputedStyle(box.current!),
        );
        context.restore();
      }
      draw(context, scene, {
        ...frame,
        target: step ? fit(step.frame, frame) : frame.view,
      });
      box.current!.dataset.playing = String(!!step);
      if (!step && facts.status !== 'playing') done.current();
      return !!step;
    },
    // The colours are read anew when the scheme changes.
    [facts, still, light, scheme],
  );

  const here = status === 'won' ? to : hereIn(props);
  const direction = directionName(
    getCompassDirection(
      { latitude: here.lat, longitude: here.lon },
      { latitude: to.lat, longitude: to.lon },
    ),
  );
  return (
    // Put anew below the result: pushed down, it counts as a layout shift. The
    // key is here, not on RouteMap, to keep the borders.
    <Fragment key={String(revealed)}>
      <Box
        ref={box}
        role="group"
        aria-label={t('Map')}
        className="hople-map"
        __vars={{ '--hople-visible-height': `${visibleHeight}px` }}
      >
        <GameMap
          paint={paint}
          over={over}
          onSize={setSize}
          home={home}
          subject={`${from.id}-${to.id}`}
          projection={steady}
          zoom={ZOOM}
          clamp={clampView}
          // While playing, only the About section is out of view.
          oneFinger={status === 'playing' ? 'map' : 'page'}
          label={`${from.name} → ${to.name}`}
        />
        <VisuallyHidden>
          <p>
            {t('You are in')} {here.name}
          </p>
          {status === 'playing' && direction && (
            <p>
              {to.name}: {t(direction)}
            </p>
          )}
          {path.map((guess, i) => (
            <p key={i}>
              {guess.city.name}
              {!guess.inside && ` (${t('outside the circle')})`}
            </p>
          ))}
          {showBest && (
            <p>
              {t('One good route:')}{' '}
              {[from, ...showBest, to].map((c) => c.name).join(' → ')}
            </p>
          )}
        </VisuallyHidden>
      </Box>
      {/* Below the map, so that it covers neither a line nor a button. */}
      {status !== 'playing' && !props.practice && (
        <Group gap="md" justify="center">
          <Text size="sm" className="hople-key hople-key-you">
            {t('Your route')}
          </Text>
          {showBest && (
            <Text size="sm" className="hople-key hople-key-best">
              {t('One of the shortest routes')}
            </Text>
          )}
        </Group>
      )}
    </Fragment>
  );
}
