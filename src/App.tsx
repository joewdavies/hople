import { Anchor, Button, Group, Modal, Text } from '@mantine/core';
import { useMediaQuery } from '@mantine/hooks';
import {
  AnswerCard,
  announce,
  EndDialog,
  GameLayout,
  GameResultSection,
  Header,
  HelpAbout,
  HowToPlay,
  MoreDailyGames,
  puzzleNumberFor,
  ResultShare,
  StatsModal,
  todayKeyLocal,
  useDailyRound,
  useLanguage,
} from '@joewdavies/minigame-kit';
import { useEffect, useMemo, useState } from 'react';
import { CityInput } from './CityInput';
import routes from './data/routes.json';
import { game, history, routeFor } from './game';
import { useGameEvents } from './lib/analytics';
import {
  bestKnownRoute,
  distanceKm,
  inside,
  resolve,
  triedSinceHop,
  type City,
} from './lib/rules';
import { loadCities, type Cities } from './lib/cities';
import { routeRadiusKm } from './lib/radius';
import { RouteMap, type Guess } from './map/RouteMap';

const day = todayKeyLocal();
const params = new URLSearchParams(window.location.search);
// shortcut: preview-only ?route=1..6, to try every route; remove at launch.
const preview = params.has('route');
const picked: (typeof routes)[number] =
  routes[Number(params.get('route')) - 1] ?? routeFor(day, routes);
const { from, to } = picked;
const radius = routeRadiusKm(distanceKm(from, to));
const routeNumber = routes.indexOf(picked) + 1;
// A preview round is saved by itself, so switching never touches another.
const roundDay = preview ? `${day}:${routeNumber}` : day;
// Before the first puzzle there is no day to count, so the route's number.
const puzzle =
  preview || day < game.firstPuzzle
    ? routeNumber
    : puzzleNumberFor(game.firstPuzzle, day);
// A saved round of another route or circle size starts afresh.
const key = `${from.id}-${to.id}-${Math.round(radius)}`;
const route = `${from.name} → ${to.name}`;

type State = { key: string; guesses: Guess[]; gaveUp: boolean };

const marker = (guesses: Guess[]) =>
  guesses.findLast((g) => g.inside)?.city ?? from;

function parse(saved: unknown): State | null {
  const state = saved as Partial<State> | null;
  return state?.key === key &&
    Array.isArray(state.guesses) &&
    state.guesses.every(
      (g) =>
        typeof g?.city?.name === 'string' &&
        Number.isFinite(g.city.lat) &&
        Number.isFinite(g.city.lon),
    )
    ? { key, guesses: state.guesses, gaveUp: state.gaveUp === true }
    : null;
}

const status = ({ guesses, gaveUp }: State) =>
  gaveUp ? 'lost' : inside(marker(guesses), to, radius) ? 'won' : 'playing';

function useCities() {
  const [cities, setCities] = useState<Cities | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    setFailed(false);
    loadCities(import.meta.env.BASE_URL)
      .then(setCities)
      .catch(() => setFailed(true));
  }, [attempt]);
  return { cities, failed, retry: () => setAttempt((n) => n + 1) };
}

export function App() {
  const { t } = useLanguage();
  const touch = !!useMediaQuery('(pointer: coarse)', false, {
    getInitialValueInEffect: false,
  });
  const { cities, failed, retry } = useCities();
  useEffect(() => {
    document.title = `${game.name} — ${t('A daily city-hopping game')}`;
  }, [t]);
  const [asking, setAsking] = useState(false);
  const {
    state,
    setState,
    gameStatus,
    over,
    restoredFinished,
    endRevealDone,
    finishReveal,
    resultRef,
    newDay,
    startNewDay,
  } = useDailyRound<State>({
    history,
    day: roundDay,
    // The kit looks again on return to the page; its one reload timer can run
    // late after a phone has slept.
    atMidnight: 'notify',
    initial: () => ({ key, guesses: [], gaveUp: false }),
    parse,
    status,
    record: (s, result) =>
      history.buildRecord({
        result,
        date: day,
        // A backup holds at most 100.
        guesses: s.guesses.slice(0, 100).map((g) => g.city.name),
        score: s.guesses.length,
        detail: route,
      }),
  });
  useEffect(() => {
    if (newDay) startNewDay();
  }, [newDay, startNewDay]);
  const revealed = over && endRevealDone;
  const count = state.guesses.length;
  useGameEvents(gameStatus, count);
  const tried = triedSinceHop(state.guesses);

  const bestRoute = useMemo(
    // Over the major cities, all here from the start.
    () => cities && bestKnownRoute(cities.index.cities, from, to, radius),
    [cities],
  );
  const beats = (typed: number) => !!bestRoute && typed < bestRoute.length;
  const score = bestRoute
    ? `${count} (${t('shortest route')} ${bestRoute.length})`
    : `${count}`;

  const lines = useMemo(
    () => [
      state.guesses.map((g) => (g.inside ? '🟩' : '🟥')).join(''), // emoji-ok: share squares
    ],
    [state.guesses],
  );
  const firstLine =
    `${game.name} #${puzzle} ${route} ` +
    (gameStatus === 'lost'
      ? `${t('gave up after')} ${count}`
      : `${t('in')} ${count}`) +
    (bestRoute ? ` (${t('shortest route')} ${bestRoute.length})` : '');
  const share = (
    <ResultShare history={history} lines={lines} firstLine={firstLine} />
  );

  /** Returns what to tell the player when nothing was guessed. */
  function move(city: City) {
    const current = marker(state.guesses);
    if (city.id === current.id) {
      return `${t('You are already in')} ${city.name}.`;
    }
    if (tried.has(city.id)) {
      return `${city.name}: ${t('already tried')}.`;
    }
    const ok = inside(current, city, radius);
    const next = {
      ...state,
      guesses: [...state.guesses, { city, inside: ok }],
    };
    setState(next);
    if (!ok) {
      announce(`${city.name} ${t('is outside the circle.')}`);
    } else if (status(next) === 'won') {
      announce(`${city.name}. ${to.name}. ${t('You won!')}`);
      if (beats(next.guesses.length)) announce(t('You found a shorter route!'));
    } else {
      announce(`${t('You are in')} ${city.name}.`);
    }
  }

  /** A known name, its file loaded. */
  function submitName(name: string) {
    return move(resolve(cities!.index, name, marker(state.guesses), radius)!);
  }

  function giveUp() {
    setAsking(false);
    setState({ ...state, gaveUp: true });
    announce(t('Game over'));
  }

  const quit = (
    <Button
      variant="subtle"
      color="gray"
      c="dimmed"
      size="compact-sm"
      flex="none"
      // With no cities there is no route to show.
      disabled={!cities}
      // It sits by the keys, so a slip must not end the round.
      onClick={() => setAsking(true)}
    >
      {t('Give up')}
    </Button>
  );

  return (
    <GameLayout
      header={
        <Header
          help={
            <HelpAbout
              rules={
                <HowToPlay
                  intro={[
                    t('Get from the start to the destination.'),
                    t(
                      'Type any city or town inside the circle, not just capitals: you hop there and the circle moves with you.',
                    ),
                    t(
                      'When the destination is inside the circle, you hop there and win.',
                    ),
                    t(
                      'A city outside the circle counts as a guess, but you stay put. Unknown names cost nothing.',
                    ),
                  ]}
                />
              }
              about={
                <>
                  <Text size="sm">
                    {t('City data:')}{' '}
                    <Anchor href="https://www.geonames.org/">GeoNames</Anchor> (
                    <Anchor href="https://creativecommons.org/licenses/by/4.0/">
                      CC BY 4.0
                    </Anchor>
                    ),{' '}
                    <Anchor href="https://www.wikidata.org/">Wikidata</Anchor> (
                    <Anchor href="https://creativecommons.org/publicdomain/zero/1.0/">
                      CC0
                    </Anchor>
                    ). {t('Borders:')}{' '}
                    <Anchor href="https://www.naturalearthdata.com/">
                      Natural Earth
                    </Anchor>
                    .
                  </Text>
                  <Text size="sm">
                    {t(
                      'This site uses GoatCounter, a privacy-friendly analytics tool. It does not use cookies or collect personal data. It only collects anonymised usage statistics to understand overall traffic patterns. Your results stay in this browser.',
                    )}
                  </Text>
                </>
              }
            />
          }
          stats={
            <StatsModal
              service={history}
              scoreChart={{
                title: t('Wins by cities typed'),
                averageLabel: t('Average cities per win:'),
                scoreLabel: t('Cities'),
                rowLabel: (cities, wins, orMore) =>
                  t('{cities} cities: {wins} wins')
                    .replace('{cities}', `${cities}${orMore ? '+' : ''}`)
                    .replace('{wins}', String(wins)),
              }}
            />
          }
        />
      }
      // Short on phones: our keyboard leaves little height.
      prompt={t(
        touch
          ? 'Get from {from} to {to}.'
          : 'Get from {from} to {to}. Name any city inside the circle, big or small.',
      )
        .replace('{from}', from.name)
        .replace('{to}', to.name)}
      playing={!over}
      about={[
        t(
          'Hople is a free daily geography game. Hop from city to city to get from the start to the destination.',
        ),
        t(
          'Name any city or town inside the circle to hop there, and the circle moves with you. When the destination is inside the circle, you win. There is no limit on guesses, but fewer is better.',
        ),
        t('Everyone gets the same route, and a new one arrives at midnight.'),
      ]}
    >
      {revealed && (
        <GameResultSection ref={resultRef} gameStatus={gameStatus}>
          <AnswerCard
            gameStatus={gameStatus}
            headline={route}
            score={score}
            detail={
              gameStatus === 'won' && beats(count)
                ? t('You found a shorter route!')
                : undefined
            }
            share={share}
          />
        </GameResultSection>
      )}

      <RouteMap
        from={from}
        to={to}
        path={state.guesses}
        radiusKm={radius}
        status={gameStatus}
        showBest={over ? (bestRoute ?? undefined) : undefined}
        onRevealDone={finishReveal}
        revealed={revealed}
      />

      {revealed && <MoreDailyGames />}

      {/* Also after the round: the best score needs the cities. */}
      {failed && (
        <Text size="sm" role="alert">
          {t('Could not load the cities.')}{' '}
          <Button variant="default" size="compact-sm" onClick={retry}>
            {t('Try again')}
          </Button>
        </Text>
      )}

      {!over && (
        <>
          <CityInput
            cities={cities}
            tried={tried}
            onCity={move}
            onName={submitName}
            touch={touch}
            first={state.guesses.length === 0}
          >
            {quit}
          </CityInput>
          {!touch && quit}
        </>
      )}

      <Modal
        opened={asking && !over}
        onClose={() => setAsking(false)}
        title={t('Give up?')}
        centered
      >
        <Text size="sm">{t('This ends today’s game as a loss.')}</Text>
        <Group grow mt="md">
          <Button variant="default" onClick={giveUp}>
            {t('Give up')}
          </Button>
          <Button data-autofocus onClick={() => setAsking(false)}>
            {t('Keep playing')}
          </Button>
        </Group>
      </Modal>

      <EndDialog
        gameStatus={gameStatus}
        ready={revealed && !restoredFinished}
        resultRef={resultRef}
        headline={route}
        score={score}
        share={share}
      />
    </GameLayout>
  );
}
