import { expect, test, type Page } from '@playwright/test';
import { expectWithoutScrolling } from '@joewdavies/minigame-kit/playwright';

// The first puzzle day plays Lisbon to Berlin, with the real cities.
async function open(page: Page) {
  await page.clock.setFixedTime(new Date('2027-01-01T12:00:00+01:00'));
  await page.route('**/games.json', (r) => r.fulfill({ json: { games: [] } }));
  await page.goto('./');
  const input = page.getByRole('combobox', { name: 'City' });
  await expect(input).toHaveAttribute('placeholder', 'Type a city');
  const map = page.getByRole('group', { name: 'Map' });
  return {
    map,
    canvas: map.locator('canvas'),
    input,
    say: async (name: string) => {
      await input.fill(name);
      await input.press('Enter');
    },
  };
}

test.describe('with the keyboard open', () => {
  test.use({ viewport: { width: 360, height: 360 } });

  test('map and input share what is left of the screen', async ({ page }) => {
    const { map, input, say } = await open(page);
    await input.focus();
    await say('Seville');
    await expect(map).toContainText('You are in Seville');
    await expectWithoutScrolling(page, map, input);
    expect((await map.boundingBox())!.height).toBeGreaterThanOrEqual(160);
  });
});

test('the map follows the height the keyboard leaves', async ({ page }) => {
  const { map, input } = await open(page);
  const tall = (await map.boundingBox())!.height;
  await page.setViewportSize({ width: 360, height: 360 });
  await expect
    .poll(async () => (await map.boundingBox())!.height)
    .toBeLessThan(tall);
  await expectWithoutScrolling(page, map, input);
});

test.describe('with motion', () => {
  test.use({ contextOptions: { reducedMotion: 'no-preference' } });

  test('a new guess takes over, and a win replays before the result', async ({
    page,
  }) => {
    const { map, canvas, say } = await open(page);
    await say('Seville');
    await expect(canvas).toHaveAttribute('data-playing', 'true');
    // Typed while the marker is in the air, or still reaching for a miss.
    await say('Tokyo');
    for (const name of ['Madrid', 'Bilbao', 'Nantes', 'Paris']) await say(name);
    await expect(map).toContainText('You are in Paris');
    await expect(canvas).toHaveAttribute('data-playing', 'false');
    await say('Essen');
    await expect(map).toContainText('You are in Berlin');
    await expect(canvas).toHaveAttribute('data-playing', 'true');
    const result = page.getByRole('region', { name: 'Game result' });
    await expect(result).toHaveCount(0);
    await expect(result).toBeAttached();
    await expect(canvas).toHaveAttribute('data-playing', 'false');
  });
});

test('without motion the map is still, and a miss shows briefly', async ({
  page,
}) => {
  const { canvas, say } = await open(page);
  await say('Seville');
  await expect(canvas).toHaveAttribute('data-playing', 'false');
  await say('Tokyo');
  await expect(canvas).toHaveAttribute('data-playing', 'true');
  await expect(canvas).toHaveAttribute('data-playing', 'false');
});

test('the game works without borders and asks for them again', async ({
  page,
}) => {
  let asked = 0;
  await page.route('**/borders.json', (route) =>
    ++asked === 1 ? route.abort() : route.continue(),
  );
  const { map, say } = await open(page);
  const again = page.waitForResponse('**/borders.json');
  await say('Seville');
  await again;
  await expect(map).toContainText('You are in Seville');
});
