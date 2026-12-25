import { Text } from '@mantine/core';
import { CountryList, useLanguage } from '@joewdavies/minigame-kit';
import { WorldMap } from '@joewdavies/minigame-kit/world-map';
import { useState } from 'react';
import routes from './data/routes.json';
import { history, routeFor } from './game';
import { visited } from './lib/visited';

/** The countries the player has hopped through, for the statistics. */
export default function Visited() {
  const { t } = useLanguage();
  // Kept: the map is drawn again whenever this array changes.
  const [codes] = useState(() =>
    visited(history.getAll(), (day) => routeFor(day, routes)),
  );
  return (
    <>
      <Text fw={600} size="sm">
        {t('Where you’ve hopped')}
      </Text>
      <Text size="sm" c="dimmed">
        {t('Countries and territories:')} {codes.length}
      </Text>
      <WorldMap correctCodes={codes} wonColor="var(--hople-you)" />
      {codes.length > 0 && (
        <CountryList
          summary={t('View countries and territories')}
          codes={codes}
        />
      )}
    </>
  );
}
