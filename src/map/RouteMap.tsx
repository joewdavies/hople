import { Card, Text } from '@mantine/core';
import { useLanguage } from '@joewdavies/minigame-kit';
import { useEffect } from 'react';
import type { City } from '../lib/rules';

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

/** Placeholder for the map: the same facts in words. */
export function RouteMap({
  from,
  to,
  path,
  status,
  showBest,
  onRevealDone,
}: RouteMapProps) {
  const { t } = useLanguage();

  useEffect(() => {
    if (status !== 'playing') onRevealDone();
  }, [status, onRevealDone]);

  const here = path.findLast((g) => g.inside)?.city ?? from;
  return (
    <Card
      withBorder
      w="100%"
      p="sm"
      h="clamp(140px, 34dvh, 420px)"
      role="group"
      aria-label={t('Map')}
      // Scrollable, so reachable by keyboard.
      tabIndex={0}
      style={{ overflowY: 'auto' }}
    >
      <Text fw={700}>
        {from.name} → {to.name}
      </Text>
      <Text size="sm">
        {t('You are in')} {status === 'won' ? to.name : here.name}
      </Text>
      {path.map((guess, i) => (
        <Text key={i} size="sm" c={guess.inside ? undefined : 'dimmed'}>
          {guess.city.name}
          {!guess.inside && ` (${t('outside the circle')})`}
        </Text>
      ))}
      {showBest && (
        <Text size="sm" fw={500}>
          {t('One good route:')}{' '}
          {[from, ...showBest, to].map((c) => c.name).join(' → ')}
        </Text>
      )}
    </Card>
  );
}
