import { readFileSync } from 'node:fs';
import type { GameResult } from '@joewdavies/minigame-kit';
import { expect, it } from 'vitest';
import { toRecord, visited } from '../../src/lib/visited';

const route = {
  from: { name: 'Lisbon', cc: 'PT' },
  to: { name: 'Berlin', cc: 'DE' },
};
const landed = (name: string, cc: string, inside = true) =>
  toRecord({ city: { id: name, name, cc, lat: 0, lon: 0 }, inside });
const game = (more: Partial<GameResult>): GameResult => ({
  date: '2026-12-26',
  countryCode: '',
  countryName: '',
  result: 'won',
  guesses: [],
  guessCount: 0,
  finishedAt: 0,
  detail: 'Lisbon → Berlin',
  ...more,
});

it('counts where the player landed, and the destination only when won', () => {
  const guesses = [
    landed('Madrid', 'ES'),
    landed('Rome', 'IT', false),
    landed('Seville', 'ES'),
    landed('Paris', 'FR'),
  ];
  expect(visited([game({ guesses })], () => route)).toEqual([
    'PT',
    'ES',
    'FR',
    'DE',
  ]);
  expect(visited([game({ guesses, result: 'lost' })], () => route)).toEqual([
    'PT',
    'ES',
    'FR',
  ]);
});

it('takes nothing for granted in older games', () => {
  const old = game({ guesses: ['Madrid', 'Paris'], detail: 'Rio → Lima' });
  expect(visited([old], () => route)).toEqual([]);
});

it('has a place on the world map for every city', () => {
  const read = (path: string) => JSON.parse(readFileSync(path, 'utf8'));
  const map = read(
    'node_modules/@joewdavies/minigame-kit/src/stats/world-topo.json',
  );
  const drawn = new Set(
    map.objects.countries.geometries.map((g: { id: string }) => g.id),
  );
  const codes = new Set<string>(['GF', 'GP', 'MQ', 'RE', 'YT', 'BQ', 'SJ']);
  for (const row of read('public/data/cities/core.json')) codes.add(row[2]);
  const guesses = [...codes].map((cc) => landed('x', cc));
  const shown = visited([game({ guesses })], () => route);
  expect(shown.filter((cc) => !drawn.has(cc))).toEqual([]);
});
