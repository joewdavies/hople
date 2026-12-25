import { Button, Flex, Text } from '@mantine/core';
import { useLanguage } from '@joewdavies/minigame-kit';
import { useState } from 'react';
import { inside, type City } from './lib/rules';
import { hereIn } from './map/steps';
import { RouteMap, type Guess } from './map/RouteMap';

const city = (name: string, cc: string, lat: number, lon: number): City => ({
  id: name,
  name,
  cc,
  lat,
  lon,
});
// Never a daily route. Paris is always too far; Marseille only at first.
const from = city('Madrid', 'ES', 40.4165, -3.7026);
const to = city('Rome', 'IT', 41.8919, 12.5113);
const choices = [
  city('Paris', 'FR', 48.8534, 2.3488),
  city('Barcelona', 'ES', 41.3888, 2.159),
  city('Marseille', 'FR', 43.2965, 5.3811),
];
const RADIUS_KM = 620;

/** How to play: a small round on the real map, by tapping instead of typing. */
export function Practice() {
  const { t } = useLanguage();
  const [path, setPath] = useState<Guess[]>([]);
  const [again, setAgain] = useState(false);
  const here = hereIn({ from, path });
  const won = inside(here, to, RADIUS_KM);
  const last = path.at(-1);

  const message = won
    ? t('{city} is inside the circle, so you hop there and win!').replace(
        '{city}',
        to.name,
      )
    : !last
      ? t('Tap a city inside the circle.')
      : last.inside
        ? t('The circle moves with you. Keep going!')
        : t('Too far! You stay put, but it counts as a guess.');

  return (
    <Flex direction="column" gap="xs" className="hople-practice">
      {/* A picture only: the text and buttons say and do everything.
          React 18 has no `inert` of its own. */}
      <div {...{ inert: '' }}>
        <RouteMap
          from={from}
          to={to}
          path={path}
          radiusKm={RADIUS_KM}
          status={won ? 'won' : 'playing'}
          practice
          onRevealDone={() => {}}
          revealed={false}
        />
      </div>
      <Text size="sm" fw={500} ta="center" role="status">
        {message}
      </Text>
      <Flex gap="xs" justify="center" wrap="wrap">
        {won ? (
          <Button
            size="sm"
            variant="default"
            // The button pressed is gone: the focus stays here.
            autoFocus
            onClick={() => {
              setPath([]);
              setAgain(true);
            }}
          >
            {t('Try again')}
          </Button>
        ) : (
          choices.map((choice, i) => (
            <Button
              key={choice.id}
              size="sm"
              px="sm"
              variant="default"
              autoFocus={again && i === 0}
              onClick={() => {
                if (choice.id === here.id) return;
                const ok = inside(here, choice, RADIUS_KM);
                setPath([...path, { city: choice, inside: ok }]);
              }}
            >
              {choice.name}
            </Button>
          ))
        )}
      </Flex>
    </Flex>
  );
}
