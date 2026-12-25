import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { expectWithoutScrolling } from '@joewdavies/minigame-kit/playwright';
import { geoDistance, geoInterpolate } from 'd3-geo';
import { readFileSync } from 'node:fs';

type City = { name: string; lat: number; lon: number };
const routes = JSON.parse(readFileSync('src/data/routes.json', 'utf8')) as {
  from: City;
  to: City;
  path: number[];
}[];
// The second day plays the second route.
const { from, to, path } = routes[1]!;

// Made-up cities along the way, under 450 km apart, and one on the far side.
const a: [number, number] = [from.lon, from.lat];
const b: [number, number] = [to.lon, to.lat];
const steps = Math.ceil((geoDistance(a, b) * 6371) / 450);
const hops = Array.from({ length: steps - 1 }, (_, i) => `Hopton ${i + 1}`);
// The cities of the shortest route we know: more than the small towns.
const row = (
  id: number,
  name: string,
  [lon, lat]: [number, number],
  population = 1000,
) => [900000 + id, name, 'PT', '', lat, lon, population, []];
const cities = [
  ...hops.map((name, i) => row(i, name, geoInterpolate(a, b)((i + 1) / steps))),
  ...path.map((id, i) =>
    row(
      id - 900000,
      `Bigton ${i + 1}`,
      geoInterpolate(a, b)((i + 1) / (path.length + 1)),
      500_000,
    ),
  ),
  row(999, 'Farville', [from.lon + 180, -from.lat]),
];

/** The city files, made up: `shards` by prefix. */
async function mockCities(
  page: Page,
  core: unknown[],
  shards: Record<string, unknown[]> = {},
) {
  await page.route('**/data/cities/*.json', (r) => {
    const file = r.request().url().split('/').pop()!;
    return r.fulfill({
      json:
        file === 'core.json'
          ? core
          : file === 'index.json'
            ? Object.keys(shards)
            : shards[file.slice(2, -5)],
    });
  });
  await page.route('**/games.json', (r) => r.fulfill({ json: { games: [] } }));
}

async function axe(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(violations).toEqual([]);
}

test('a miss, a hop and a win on a small phone', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-26T12:00:00+01:00'));
  await mockCities(page, cities);
  await page.goto('./');
  const input = page.getByRole('combobox', { name: 'City' });
  await expect(input).toHaveAttribute('placeholder', 'Type any city or town');
  await expectWithoutScrolling(page, input);
  await axe(page);
  const map = page.getByRole('group', { name: 'Map' });
  const send = async (name: string) => {
    await input.fill(name);
    await input.press('Enter');
  };

  await send('Nowhere at all');
  await expect(page.getByText('We couldn’t find that one.')).toBeVisible();
  await axe(page);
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
  // axe must not read the dialog half faded in.
  await page.waitForTimeout(600);
  await axe(page);
  await dialog.getByRole('button', { name: 'See result' }).click();
  // The miss counts, so the small towns only equal the route we know.
  await expect(page.getByRole('region', { name: 'Game result' })).toContainText(
    `${path.length} (shortest route ${path.length})`,
  );
  await expectWithoutScrolling(
    page,
    page.getByRole('region', { name: 'Game result' }).getByRole('heading'),
    page.getByRole('button', { name: 'Share result' }).first(),
  );
});

test('a route shorter than ours is praised', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-26T12:00:00+01:00'));
  await mockCities(page, cities);
  await page.goto('./');
  const input = page.getByRole('combobox', { name: 'City' });
  await expect(input).toHaveAttribute('placeholder', 'Type any city or town');
  for (const name of hops) {
    await input.fill(name);
    await input.press('Enter');
  }
  await expect(page.getByTestId('announcer')).toContainText(
    'You found a shorter route!',
  );
  await expect(page.getByRole('region', { name: 'Game result' })).toContainText(
    'You found a shorter route!',
  );
});

test('giving up asks first', async ({ page }) => {
  await page.goto('./');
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

// A town only in a file of its own, one hop along.
const townAt = geoInterpolate(a, b)(1 / steps);
const town = row(2000, 'Quorn', townAt);
const shard = '**/data/cities/p-quo.json';

async function openWithShard(page: Page) {
  await page.clock.setFixedTime(new Date('2026-12-26T12:00:00+01:00'));
  await mockCities(page, [row(999, 'Farville', [0, 0])], { quo: [town] });
  await page.goto('./');
  const input = page.getByRole('combobox', { name: 'City' });
  await expect(input).toHaveAttribute('placeholder', 'Type any city or town');
  return { input, map: page.getByRole('group', { name: 'Map' }) };
}

const saved = (page: Page) =>
  page.evaluate(() => Object.values(localStorage).join());

test('a name sent waits for its file, fetched once', async ({ page }) => {
  const { input, map } = await openWithShard(page);
  let asked = 0;
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(shard, async (r) => {
    asked++;
    await held;
    await r.fallback();
  });
  await input.fill('Quorn');
  await input.press('Enter');
  await input.press('Enter');
  await expect(page.getByText('Loading cities…')).toBeVisible();
  await expect(page.getByText('We couldn’t find that one.')).toHaveCount(0);
  release();
  await expect(map).toContainText('You are in Quorn');
  expect(asked).toBe(1);
  expect((await saved(page)).match(/"name":"Quorn"/g)).toHaveLength(1);
});

test('an answer for a name since changed does nothing', async ({ page }) => {
  const { input, map } = await openWithShard(page);
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(shard, async (r) => {
    await held;
    await r.fallback();
  });
  await input.fill('Quorn');
  await input.press('Enter');
  await input.fill('Quorn x');
  const answered = page.waitForResponse(shard);
  release();
  await answered;
  await page.waitForTimeout(200);
  await expect(map).toContainText(`You are in ${from.name}`);
  await expect(input).toHaveValue('Quorn x');
});

test('a file that fails to load costs nothing', async ({ page }) => {
  const { input, map } = await openWithShard(page);
  let fail = true;
  await page.route(shard, (r) => (fail ? r.abort() : r.fallback()));
  await input.fill('Quorn');
  await input.press('Enter');
  await expect(
    page.getByRole('status').filter({ hasText: 'Could not load' }),
  ).toBeVisible();
  await expect(page.getByText('We couldn’t find that one.')).toHaveCount(0);
  await expect(input).toHaveValue('Quorn');
  expect(await saved(page)).not.toContain('"name":"Quorn"');
  fail = false;
  await input.press('Enter');
  await expect(map).toContainText('You are in Quorn');
});

test('a slip in the first letters finds another file', async ({ page }) => {
  const { input, map } = await openWithShard(page);
  await input.fill('Uqorn');
  await input.press('Enter');
  await expect(page.getByText('Did you mean…?')).toBeVisible();
  await expect(page.getByRole('option', { name: /^Quorn/ })).toBeVisible();
  await expect(map).toContainText(`You are in ${from.name}`);
});

for (const desktop of [false, true])
  test.describe(desktop ? 'on a desktop' : 'on a phone', () => {
    if (desktop) test.use({ hasTouch: false, isMobile: false });

    test('an unknown name can be reported missing', async ({ page }) => {
      const { input } = await openWithShard(page);
      await input.fill('Xyzzy & co');
      await input.press('Enter');
      const link = page.getByRole('link', { name: 'Tell us it’s missing' });
      await expect(link).toBeInViewport();
      await expect(input).toBeFocused();
      const url = new URL((await link.getAttribute('href'))!);
      expect(url.pathname).toBe('/joewdavies/hople/issues/new');
      expect(url.searchParams.get('title')).toBe('Missing city: Xyzzy & co');
      expect(url.searchParams.get('body')).toContain('Xyzzy & co');
      await expect(link).toHaveAttribute('target', '_blank');
      await expect(link).toHaveAttribute('rel', /noopener/);
      await axe(page);
      await input.press(desktop ? 'Tab' : 'Shift+Tab');
      await expect(link).toBeFocused();
      await input.fill('X');
      await expect(link).toHaveCount(0);
    });
  });
