import { expect, test, type Page } from '@playwright/test';

// Real routes and cities. Route 1 is Lisbon to Berlin, route 2 starts in
// Santiago.
async function open(page: Page, query = '') {
  await page.goto(`./${query}`);
  const input = page.getByRole('combobox', { name: 'City' });
  const map = page.getByRole('group', { name: 'Map' });
  await expect(map).toBeVisible();
  return {
    map,
    input,
    say: async (name: string) => {
      await expect(input).toHaveAttribute('placeholder', 'Type a city');
      await input.fill(name);
      await input.press('Enter');
      // Typing on before the name's file is in would drop it.
      // Gone, too, once the round is over.
      await expect(input.and(page.locator(':not([value=""])'))).toHaveCount(0);
    },
  };
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2027-01-01T12:00:00+01:00'));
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

test('each preview route keeps its own round', async ({ page }) => {
  let round = await open(page, '?route=1');
  await round.say('Seville');
  await expect(round.map).toContainText('You are in Seville');
  round = await open(page);
  await expect(round.map).toContainText('You are in Lisbon');
  round = await open(page, '?route=6');
  await expect(round.map).toContainText('You are in London');
  round = await open(page, '?route=1');
  await expect(round.map).toContainText('You are in Seville');
});

test('before the first puzzle the share shows the route number', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-12-24T12:00:00+01:00'));
  await page.addInitScript(() => {
    navigator.share = async (data) => {
      document.body.dataset.shared = data?.text;
    };
  });
  await open(page, '?route=2');
  await page.getByRole('button', { name: 'Give up' }).click();
  await page
    .getByRole('dialog', { name: 'Give up?' })
    .getByRole('button', { name: 'Give up' })
    .click();
  const dialog = page.getByRole('dialog', { name: 'Game over' });
  await dialog.getByRole('button', { name: 'Share result' }).click();
  await expect(page.locator('body')).toHaveAttribute(
    'data-shared',
    /^Hople #2 Santiago → Houston/,
  );
});
