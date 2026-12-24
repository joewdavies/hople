import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { expectWithoutScrolling } from '@joewdavies/minigame-kit/playwright';
import { geoDistance, geoInterpolate } from 'd3-geo';
import { readFileSync } from 'node:fs';

type City = { name: string; lat: number; lon: number };
const routes = JSON.parse(readFileSync('src/data/routes.json', 'utf8')) as {
  from: City;
  to: City;
}[];
// The first puzzle day plays the first route.
const { from, to } = routes[0]!;

// Made-up cities along the way, under 450 km apart, and one on the far side.
const a: [number, number] = [from.lon, from.lat];
const b: [number, number] = [to.lon, to.lat];
const steps = Math.ceil((geoDistance(a, b) * 6371) / 450);
const hops = Array.from({ length: steps - 1 }, (_, i) => `Hopton ${i + 1}`);
// Well-known cities 250 to 300 km apart: two are too far for one hop, so the
// best known route is longer than the one through the small towns.
const bigSteps = Math.ceil((geoDistance(a, b) * 6371) / 300);
const row = (
  id: number,
  name: string,
  [lon, lat]: [number, number],
  population = 1000,
) => [900000 + id, name, 'PT', '', lat, lon, population, []];
const cities = [
  ...hops.map((name, i) => row(i, name, geoInterpolate(a, b)((i + 1) / steps))),
  ...Array.from({ length: bigSteps - 1 }, (_, i) =>
    row(
      500 + i,
      `Bigton ${i + 1}`,
      geoInterpolate(a, b)((i + 1) / bigSteps),
      500_000,
    ),
  ),
  row(999, 'Farville', [from.lon + 180, -from.lat]),
];

async function axe(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(violations).toEqual([]);
}

test('a miss, a hop and a win on a small phone', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-01-01T12:00:00+01:00'));
  await page.route('**/data/cities.json', (r) => r.fulfill({ json: cities }));
  await page.route('**/games.json', (r) => r.fulfill({ json: { games: [] } }));
  await page.goto('./');
  const input = page.getByRole('combobox', { name: 'City' });
  await expect(input).toHaveAttribute('placeholder', 'Type a city');
  await expectWithoutScrolling(page, input);
  await axe(page);
  const map = page.getByRole('group', { name: 'Map' });
  const send = async (name: string) => {
    await input.fill(name);
    await input.press('Enter');
  };

  await send('Nowhere at all');
  await expect(page.getByText('No city found called')).toBeVisible();
  await expect(map).not.toContainText('Nowhere');

  const height = (await map.boundingBox())!.height;
  await input.fill(hops[0]!);
  await expect(page.getByRole('option').first()).toBeVisible();
  expect((await map.boundingBox())!.height).toBe(height);
  await send('Farville');
  await expect(map).toContainText('Farville (outside the circle)');
  await expect(map).toContainText(`You are in ${from.name}`);
  await expect(page.locator('.mantine-Notification-root')).toHaveCount(0);

  // Tried: marked, and free to pick or type again. Also after a reload.
  await page.reload();
  await input.fill('Farville');
  const tried = page.getByRole('option', { name: /Farville.*already tried/ });
  await expect(tried).toHaveAttribute('aria-disabled', 'true');
  await tried.click({ force: true });
  await expect(page.getByText('Farville: already tried.')).toBeVisible();
  await send('Farville');
  await expect(input).toHaveValue('');

  // A typo is asked about, never sent.
  await send('Hoptn 1');
  await expect(page.getByText('Did you mean…?')).toBeVisible();
  await expect(map).toContainText(`You are in ${from.name}`);
  expect((await map.boundingBox())!.height).toBe(height);
  expect(
    await page.evaluate(() => Object.values(localStorage).join()),
  ).not.toContain('"name":"Hopton');

  // The first hop by tapping its suggestion.
  await input.fill(hops[0]!);
  await page.getByRole('option', { name: /Hopton 1,/ }).click();
  await expect(map).toContainText('You are in Hopton 1');

  const dialog = page.getByRole('dialog', { name: 'You won!' });
  for (const name of hops.slice(1)) {
    if (!(await input.isVisible())) break;
    await send(name);
  }
  await expect(dialog).toBeVisible();
  await expect(page.getByTestId('announcer')).toContainText(
    'You found a shorter route!',
  );
  // axe must not read the dialog half faded in.
  await page.waitForTimeout(600);
  await axe(page);
  await dialog.getByRole('button', { name: 'See result' }).click();
  await expect(page.getByRole('region', { name: 'Game result' })).toContainText(
    'You found a shorter route!',
  );
  await expectWithoutScrolling(
    page,
    page.getByRole('region', { name: 'Game result' }).getByRole('heading'),
    page.getByRole('button', { name: 'Share result' }).first(),
  );
});

test('giving up asks first', async ({ page }) => {
  await page.goto('./?route=1');
  const dialog = page.getByRole('dialog', { name: 'Give up?' });
  await page.getByRole('button', { name: 'Give up' }).click();
  await dialog.getByRole('button', { name: 'Keep playing' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('region', { name: 'Game result' })).toHaveCount(
    0,
  );
  await page.getByRole('button', { name: 'Give up' }).click();
  await dialog.getByRole('button', { name: 'Give up' }).click();
  await expect(
    page.getByRole('region', { name: 'Game result' }),
  ).toBeAttached();
});
