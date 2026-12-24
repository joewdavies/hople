import { Box, useComputedColorScheme, VisuallyHidden } from '@mantine/core';
import { useReducedMotion } from '@mantine/hooks';
import {
  directionName,
  getCompassDirection,
  useLanguage,
  type MapView,
} from '@joewdavies/minigame-kit';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { City } from '../lib/rules';
import { draw, drawLand, type Borders, type Land } from './draw';
import { fit, routeProjection, viewBetween } from './geometry';
import {
  easeInOut,
  hereIn,
  rest,
  stepsBetween,
  type Facts,
  type Step,
} from './steps';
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
};

const MAX_RATIO = 2.5;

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

/**
 * The map: one canvas of its own, as SVG would redraw every border in each
 * frame of the camera, and the kit's GameMap brings the pan and zoom that
 * Hople does without.
 */
export function RouteMap(props: RouteMapProps) {
  const { from, to, path, radiusKm, status, showBest, onRevealDone } = props;
  const { t } = useLanguage();
  const scheme = useComputedColorScheme('light');
  const reducedMotion = useReducedMotion(undefined, {
    getInitialValueInEffect: false,
  });
  const visibleHeight = useVisibleHeight();
  const canvas = useRef<HTMLCanvasElement>(null);
  const projection = useMemo(() => routeProjection(from, to), [from, to]);

  const land = useRef<Land | null>(null);
  const shown = useRef<Facts | null>(null);
  /** What is playing: the steps left, when the first began and from where. */
  const run = useRef<{ steps: Step[]; start: number; view: MapView } | null>(
    null,
  );
  const view = useRef<MapView | null>(null);
  const frame = useRef(0);
  const done = useRef(onRevealDone);
  useLayoutEffect(() => {
    done.current = onRevealDone;
  });

  /** Draws the map as it is now, and goes on while something plays. */
  const render = useCallback(() => {
    cancelAnimationFrame(frame.current);
    const element = canvas.current;
    const facts = shown.current;
    if (!element || !facts) return;
    const size = { width: element.clientWidth, height: element.clientHeight };
    if (!size.width || !size.height) return;
    const ratio = Math.min(window.devicePixelRatio || 1, MAX_RATIO);
    const [wide, high] = [size.width * ratio, size.height * ratio].map(
      Math.round,
    ) as [number, number];
    if (element.width !== wide || element.height !== high) {
      element.width = wide;
      element.height = high;
    }

    const now = performance.now();
    const playing = run.current;
    while (playing?.steps[0] && now - playing.start >= playing.steps[0].ms) {
      const over = playing.steps.shift()!;
      playing.start += over.ms;
      playing.view = fit(over.frame, size);
    }
    const step = playing?.steps[0];
    const still = step ? null : rest(facts, projection);
    const target = fit(step?.frame ?? still!.frame, size);
    const p = step ? (now - playing!.start) / step.ms : 1;
    view.current = step
      ? viewBetween(
          playing!.view,
          target,
          easeInOut(Math.min(1, p / 0.7)),
          size,
        )
      : target;
    draw(element.getContext('2d')!, step?.scene(p) ?? still!.scene, {
      ...size,
      ratio,
      view: view.current,
      target,
      land: land.current,
      projection,
    });
    if (step) frame.current = requestAnimationFrame(render);
    else {
      run.current = null;
      element.dataset.playing = 'false';
      if (facts.status !== 'playing') done.current();
    }
  }, [projection]);

  // The borders. If they fail to load, the next guess asks again.
  useEffect(() => {
    if (land.current) return;
    const stop = new AbortController();
    fetch(`${import.meta.env.BASE_URL}data/borders.json`, {
      signal: stop.signal,
    })
      .then((response) => {
        if (!response.ok) throw new Error(String(response.status));
        return response.json() as Promise<Borders>;
      })
      .then((borders) => {
        land.current = drawLand(borders, projection);
        render();
      })
      .catch(() => {});
    return () => stop.abort();
  }, [path.length, projection, render]);

  useLayoutEffect(() => {
    const before = shown.current;
    const facts = { from, to, path, radiusKm, status, showBest };
    shown.current = facts;
    let steps = stepsBetween(before, facts, projection);
    // Without motion a missed city still shows for a moment, standing still.
    if (reducedMotion)
      steps = steps
        .slice(0, 1)
        .filter((step) => step.scene(0.5).miss)
        .map((step) => ({ ...step, scene: () => step.scene(1) }));
    if (steps.length && view.current) {
      // A new guess takes over from whatever is playing, camera and all.
      const start = fit(steps[0]!.frame, {
        width: canvas.current!.clientWidth,
        height: canvas.current!.clientHeight,
      });
      run.current = {
        steps,
        start: performance.now(),
        view: reducedMotion ? start : view.current,
      };
      canvas.current!.dataset.playing = 'true';
    } else run.current = null;
    render();
  }, [
    from,
    to,
    path,
    radiusKm,
    status,
    showBest,
    projection,
    reducedMotion,
    render,
  ]);

  // Colours are read when drawing; Mantine sets the scheme in its own effect.
  useEffect(() => {
    frame.current = requestAnimationFrame(render);
    return () => cancelAnimationFrame(frame.current);
  }, [scheme, render]);

  useEffect(() => {
    const observer = new ResizeObserver(render);
    observer.observe(canvas.current!);
    // Phones may throw a background tab's canvas away.
    document.addEventListener('visibilitychange', render);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', render);
    };
  }, [render]);

  const here = status === 'won' ? to : hereIn(props);
  const direction = directionName(
    getCompassDirection(
      { latitude: here.lat, longitude: here.lon },
      { latitude: to.lat, longitude: to.lon },
    ),
  );
  return (
    <Box
      role="group"
      aria-label={t('Map')}
      className="hople-map"
      __vars={{ '--hople-visible-height': `${visibleHeight}px` }}
    >
      <canvas
        ref={canvas}
        role="img"
        aria-label={`${from.name} → ${to.name}`}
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
  );
}
