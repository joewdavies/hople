import { expect, test, type Page } from '@playwright/test';
import { expectWithoutScrolling } from '@joewdavies/minigame-kit/playwright';

// The first puzzle day plays Lisbon to Berlin, with the real cities.
async function open(page: Page) {
  await page.clock.setFixedTime(new Date('2026-12-26T12:00:00+01:00'));
  await page.route('**/games.json', (r) => r.fulfill({ json: { games: [] } }));
  await page.goto('./');
  const input = page.getByRole('combobox', { name: 'City' });
  await expect(input).toHaveAttribute('placeholder', 'Type any city or town');
  const map = page.getByRole('group', { name: 'Map' });
  return {
    map,
    canvas: map.locator('canvas'),
    input,
    /** The phone's own keyboard is what shrinks the screen. */
    useSystemKeyboard: () =>
      page.getByRole('button', { name: 'System keyboard' }).tap(),
    say: async (name: string) => {
      await input.fill(name);
      await input.press('Enter');
      // Typing on before the name's file is in would drop it.
      // Gone, too, once the round is over.
      await expect(input.and(page.locator(':not([value=""])'))).toHaveCount(0);
    },
  };
}

test.describe('with the keyboard open', () => {
  test.use({ viewport: { width: 360, height: 360 } });

  test('map and input share what is left of the screen', async ({ page }) => {
    const { map, input, say, useSystemKeyboard } = await open(page);
    // Ours is not made for so short a screen until the phone's replaces it.
    await useSystemKeyboard();
    await expect(input).toHaveAttribute('inputmode', 'text');
    await expect(input).toBeFocused();
    await say('Seville');
    await expect(map).toContainText('You are in Seville');
    await expectWithoutScrolling(page, map, input);
    expect((await map.boundingBox())!.height).toBeGreaterThanOrEqual(160);
  });
});

test('the map follows the height the keyboard leaves', async ({ page }) => {
  const { map, input, useSystemKeyboard } = await open(page);
  await useSystemKeyboard();
  const tall = (await map.boundingBox())!.height;
  await page.setViewportSize({ width: 360, height: 360 });
  await expect
    .poll(async () => (await map.boundingBox())!.height)
    .toBeLessThan(tall);
  await expectWithoutScrolling(page, map, input);
});

for (const height of [640, 560])
  test(`a hop with only our keyboard, 360x${height}`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height });
    const { map, input } = await open(page);
    const strip = page.locator('.hople-strip');
    await expect(strip).toContainText('not just capitals');
    const keyboard = page.getByRole('group', { name: 'Keyboard' });
    const press = (name: string) =>
      keyboard.getByRole('button', { name, exact: true }).tap();
    const type = async (word: string) => {
      for (const letter of word) await press(letter);
    };
    await expect(input).toHaveAttribute('inputmode', 'none');

    await type('SEVILX');
    await press('Backspace');
    await type('L');
    await expect(input).toHaveValue('sevill');
    const first = page.getByRole('option', { name: /^Seville, Spain/ });
    await expect(first).toBeVisible();
    await expectWithoutScrolling(page, map, first, input, keyboard);
    const mapHeight = (await map.boundingBox())!.height;
    // Nothing covers the input or the map.
    const list = page.getByRole('listbox');
    const bottom = async (of: typeof map) => {
      const box = (await of.boundingBox())!;
      return box.y + box.height;
    };
    await expect
      .poll(async () => (await list.boundingBox())!.y - (await bottom(map)))
      .toBeGreaterThanOrEqual(0);
    expect(await bottom(list)).toBeLessThanOrEqual(
      (await input.boundingBox())!.y,
    );
    await first.tap();
    await expect(input).toBeFocused();
    expect((await map.boundingBox())!.height).toBe(mapHeight);
    await expect(map).toContainText('You are in Seville');
    await expect(strip).toHaveText('');

    await type('XQ');
    await press('Enter');
    const message = page
      .getByRole('status')
      .filter({ hasText: 'couldn’t find' });
    await expect(message).toBeVisible();
    await expect(page.locator('.mantine-Notification-root')).toHaveCount(0);

    // Enter sends the typed name, with no accents needed.
    await type('MALAGA');
    await press('Enter');
    await expect(map).toContainText('You are in Málaga');

    // The phone's keyboard takes over until the input is left.
    await press('System keyboard');
    await expect(keyboard).toHaveCount(0);
    await expect(input).toBeFocused();
    await input.blur();
    await expect(keyboard).toBeVisible();
    await expect(input).toHaveAttribute('inputmode', 'none');
  });

test.describe('on a desktop', () => {
  test.use({ hasTouch: false, isMobile: false });

  test('there is no keyboard of ours', async ({ page }) => {
    const { input } = await open(page);
    await expect(page.getByRole('group', { name: 'Keyboard' })).toHaveCount(0);
    await expect(input).not.toHaveAttribute('inputmode');
  });
});

test.describe('with motion', () => {
  test.use({ contextOptions: { reducedMotion: 'no-preference' } });

  test('a new guess takes over, and a win replays before the result', async ({
    page,
  }) => {
    const { map, say } = await open(page);
    await say('Seville');
    await expect(map).toHaveAttribute('data-playing', 'true');
    // Typed while the marker is in the air, or still reaching for a miss.
    await say('Tokyo');
    for (const name of ['Madrid', 'Bilbao', 'Nantes', 'Paris']) await say(name);
    await expect(map).toContainText('You are in Paris');
    await expect(map).toHaveAttribute('data-playing', 'false');
    await say('Essen');
    await expect(map).toContainText('You are in Berlin');
    await expect(map).toHaveAttribute('data-playing', 'true');
    const result = page.getByRole('region', { name: 'Game result' });
    await expect(result).toHaveCount(0);
    await expect(result).toBeAttached({ timeout: 10_000 }); // the best route draws too
    await expect(map).toHaveAttribute('data-playing', 'false');
  });
});

test('without motion the map is still, and a miss shows briefly', async ({
  page,
}) => {
  const { map, say } = await open(page);
  await say('Seville');
  await expect(map).toHaveAttribute('data-playing', 'false');
  await say('Tokyo');
  await expect(map).toHaveAttribute('data-playing', 'true');
  await expect(map).toHaveAttribute('data-playing', 'false');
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

test('the map moves by hand, and the next guess frames it anew', async ({
  page,
}) => {
  const { map, say } = await open(page);
  const reset = map.getByRole('button', { name: 'Reset view' });
  await expect(reset).toHaveCount(0);
  for (const name of ['Seville', 'Tokyo']) {
    await map.getByRole('button', { name: 'Zoom in' }).tap();
    await expect(reset).toBeVisible();
    await say(name);
    await expect(map).toContainText(name);
    await expect(reset).toHaveCount(0);
  }
  await map.getByRole('button', { name: 'Full screen', exact: true }).tap();
  const full = page.getByRole('dialog', { name: 'Full screen map' });
  expect(await full.boundingBox()).toMatchObject({ width: 360, height: 640 });
  await full.getByRole('button', { name: 'Exit full screen' }).tap();
  await expect(full).toHaveCount(0);
});

test('all the buttons fit the lowest map', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 460 });
  const { map } = await open(page);
  await map.getByRole('button', { name: 'Zoom in' }).tap();
  await expectWithoutScrolling(page, map);
  const box = (await map.boundingBox())!;
  const last = (await map
    .getByRole('button', { name: 'Reset view' })
    .boundingBox())!;
  expect(last.y + last.height).toBeLessThanOrEqual(box.y + box.height);
});

/** Real touches: `paths` has where each finger starts and ends. */
async function drag(page: Page, ...paths: [number, number, number, number][]) {
  const client = await page.context().newCDPSession(page);
  const at = (share: number) =>
    paths.map(([x0, y0, x1, y1], id) => ({
      id,
      x: x0 + (x1 - x0) * share,
      y: y0 + (y1 - y0) * share,
    }));
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', share = 0) =>
    client.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' ? [] : at(share),
    });
  await send('touchStart');
  for (let i = 1; i <= 10; i++) await send('touchMove', i / 10);
  await send('touchEnd');
}

test('fingers on the map move it, not the page; elsewhere they scroll to the About section', async ({
  page,
}) => {
  const { map, say } = await open(page);
  const about = page.getByRole('region', { name: 'About Hople' });
  await expect(about.getByRole('link', { name: 'Statle' })).toBeVisible();
  expect((await about.boundingBox())!.y).toBeGreaterThanOrEqual(640);
  const scrolled = () => page.evaluate(() => scrollY);
  const reset = map.getByRole('button', { name: 'Reset view' });
  const box = (await map.boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;

  // One finger, up: it would scroll the page if the map let it.
  await drag(page, [x, y + 50, x, y - 50]);
  await expect(reset).toBeVisible();
  expect(await scrolled()).toBe(0);
  await reset.tap();
  await expect(reset).toHaveCount(0);

  // Two fingers apart: a zoom.
  await drag(page, [x - 20, y, x - 90, y], [x + 20, y, x + 90, y]);
  await expect(reset).toBeVisible();
  expect(await scrolled()).toBe(0);

  // Beside the map the page scrolls, and a guess still plays from there.
  await drag(page, [x, box.y - 12, x, 5]);
  await expect.poll(scrolled).toBeGreaterThan(0);
  await say('Seville');
  await expect(map).toContainText('You are in Seville');
});
