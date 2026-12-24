import { geoAzimuthalEqualArea } from 'd3-geo';
import { expect, test } from 'vitest';
import { stepsBetween } from '../../src/map/steps';

const city = (id: number, lon: number) => ({
  id,
  name: `c${id}`,
  cc: 'PT',
  lat: 40,
  lon,
});
const playing = {
  from: city(1, 0),
  to: city(3, 8),
  path: [],
  radiusKm: 450,
  status: 'playing' as const,
  showBest: undefined,
};

test('a win draws the best route only after the player’s own has played', () => {
  const won = {
    ...playing,
    path: [{ city: city(2, 4), inside: true }],
    status: 'won' as const,
    showBest: [city(4, 4)],
  };
  const steps = stepsBetween(playing, won, geoAzimuthalEqualArea());
  const drawn = steps.map((s) => s.scene(1).bestHops);
  // Hop, last hop, replay, best route, a last look.
  expect(drawn).toEqual([0, 0, 0, 2, 2]);
});
