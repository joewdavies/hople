import { expect, test, type Page } from '@playwright/test';

// Real routes and cities. The second day is Lisbon to Berlin, the first is
// London to Sydney.
async function open(page: Page) {
  await page.goto('./');
  const input = page.getByRole('combobox', { name: 'City' });
  const map = page.getByRole('group', { name: 'Map' });
  await expect(map).toBeVisible();
  return {
    map,
    input,
    say: async (name: string) => {
      await expect(input).toHaveAttribute(
        'placeholder',
        'Type any city or town',
      );
      await input.fill(name);
      await input.press('Enter');
      // Typing on before the name's file is in would drop it.
      // Gone, too, once the round is over.
      await expect(input.and(page.locator(':not([value=""])'))).toHaveCount(0);
    },
  };
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-26T12:00:00+01:00'));
  await page.route('**/games.json', (r) => r.fulfill({ json: { games: [] } }));
});

test('a reload resumes, during and after the round', async ({ page }) => {
  const { map, say } = await open(page);
  await say('Seville');
  await expect(map).toContainText('You are in Seville');
  await page.reload();
  await expect(map).toContainText('You are in Seville');

  for (const name of ['Madrid', 'Bilbao', 'Nantes', 'Paris', 'Essen'])
    await say(name);
  const result = page.getByRole('region', { name: 'Game result' });
  await expect(result).toContainText('6 (shortest route 6)');
  // On one line, in the popup and on the card.
  for (const score of await page.getByText('6 (shortest route 6)').all())
    expect((await score.boundingBox())!.height).toBeLessThan(40);
  await page.reload();
  await expect(result).toContainText('6 (shortest route 6)');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // With the cities failing, the finished round can still ask for them again.
  let fail = true;
  await page.route('**/cities/core.json', (r) =>
    fail ? r.abort() : r.continue(),
  );
  await page.reload();
  const again = page.getByRole('button', { name: 'Try again' });
  await expect(again).toBeVisible();
  fail = false;
  await again.click();
  await expect(result).toContainText('6 (shortest route 6)');
});

test('the next day has a new route, and the share its number', async ({
  page,
}) => {
  await page.addInitScript(() => {
    navigator.share = async (data) => {
      document.body.dataset.shared = data?.text;
    };
  });
  await page.clock.setFixedTime(new Date('2026-12-25T12:00:00+01:00'));
  let round = await open(page);
  await expect(round.map).toContainText('You are in London');
  await page.clock.setFixedTime(new Date('2026-12-26T12:00:00+01:00'));
  round = await open(page);
  await expect(round.map).toContainText('You are in Lisbon');
  await page.getByRole('button', { name: 'Give up' }).click();
  await page
    .getByRole('dialog', { name: 'Give up?' })
    .getByRole('button', { name: 'Give up' })
    .click();
  const dialog = page.getByRole('dialog', { name: 'Game over' });
  await dialog.getByRole('button', { name: 'Share result' }).click();
  await expect(page.locator('body')).toHaveAttribute(
    'data-shared',
    /^Hople #2 Lisbon → Berlin/,
  );
});

/** Sums the layout shifts from now on, as Google's CLS does. */
const watchShifts = (page: Page) =>
  page.evaluate(() => {
    const seen = window as unknown as { shift: number };
    seen.shift = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        const { value, hadRecentInput } = entry as PerformanceEntry & {
          value: number;
          hadRecentInput: boolean;
        };
        if (!hadRecentInput) seen.shift += value;
      }
    }).observe({ type: 'layout-shift' });
  });

const shifted = (page: Page) =>
  page.evaluate(() => (window as unknown as { shift: number }).shift);

test('the result does not count as a layout shift', async ({ page }) => {
  // Without motion the result comes at once, and a shift that soon is excused.
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const { say } = await open(page);
  for (const name of ['Seville', 'Madrid', 'Bilbao', 'Nantes', 'Paris'])
    await say(name);
  await watchShifts(page);
  await say('Essen');
  await page.getByRole('region', { name: 'Game result' }).waitFor();
  // Past the next frame, when a shift would be reported.
  await page.waitForTimeout(300);
  expect(await shifted(page)).toBeLessThan(0.1);
});

test('GoatCounter hears once how a round ended', async ({ page }) => {
  // The real script does not count on localhost; this one keeps the events.
  await page.route('**/gc.zgo.at/count.js', (r) =>
    r.fulfill({
      contentType: 'text/javascript',
      body: 'window.counted = []; window.goatcounter = { count: (e) => window.counted.push(e.path) };',
    }),
  );
  const counted = () =>
    page.evaluate(() => (window as unknown as { counted: string[] }).counted);
  const { say } = await open(page);
  for (const name of ['Seville', 'Madrid', 'Bilbao', 'Nantes', 'Paris'])
    await say(name);
  expect(await counted()).toEqual([]);
  await say('Essen');
  await expect.poll(counted).toEqual(['won-6']);
  await page.reload();
  await page.getByRole('region', { name: 'Game result' }).waitFor();
  expect(await counted()).toEqual([]);

  await page.clock.setFixedTime(new Date('2026-12-27T12:00:00+01:00'));
  await open(page);
  await page.getByRole('button', { name: 'Give up' }).click();
  await page
    .getByRole('dialog', { name: 'Give up?' })
    .getByRole('button', { name: 'Give up' })
    .click();
  await expect.poll(counted).toEqual(['failed']);
});

test('a sample is played apart from the day and starts afresh', async ({
  page,
}) => {
  await page.goto('./?sample=1');
  await expect(page.getByText('Get from Dakar to Melbourne.')).toBeVisible();
  const giveUp = page.getByRole('button', { name: 'Give up' });
  await giveUp.click();
  await page
    .getByRole('dialog', { name: 'Give up?' })
    .getByRole('button', { name: 'Give up' })
    .click();
  await page.getByRole('region', { name: 'Game result' }).waitFor();
  // Only the samples' own history mentions the route.
  const kept = await page.evaluate(() =>
    Object.keys(localStorage).filter((key) =>
      localStorage.getItem(key)!.includes('Dakar'),
    ),
  );
  expect(kept).toHaveLength(1);
  expect(kept[0]).toMatch(/^hople-sample/);
  await page.reload();
  await expect(giveUp).toBeVisible();

  await page.goto('./');
  await expect(page.getByText('Get from Dakar')).toHaveCount(0);
  await expect(giveUp).toBeVisible();
});

test('the statistics map the countries hopped through', async ({ page }) => {
  const { say } = await open(page);
  for (const name of ['Seville', 'Rome', 'Madrid', 'Bilbao', 'Nantes'])
    await say(name);
  for (const name of ['Paris', 'Essen']) await say(name);
  await page.getByRole('region', { name: 'Game result' }).waitFor();
  // As it was kept before, without countries: opened again, it counts once.
  await page.evaluate(() => {
    const key = 'hopleHistory.v1';
    const kept = JSON.parse(localStorage.getItem(key)!);
    kept.items[0].guesses = kept.items[0].guesses.map(
      (guess: string) => guess.split(',')[0],
    );
    localStorage.setItem(key, JSON.stringify(kept));
  });
  await page.reload();
  await page.getByRole('region', { name: 'Game result' }).waitFor();
  await page.getByRole('button', { name: 'Open stats' }).click();
  const stats = page.getByRole('dialog', { name: 'Statistics' });
  await expect(stats).toContainText('Countries and territories: 4');
  await stats.getByText('View countries and territories').click();
  for (const country of ['Portugal', 'Spain', 'France', 'Germany'])
    await expect(
      stats.locator('details').getByText(country, { exact: true }),
    ).toBeVisible();
  await expect(stats.getByText('Lisbon → Berlin')).toHaveCount(1);
  await expect(stats.locator('svg path.country').first()).toBeAttached();
});
