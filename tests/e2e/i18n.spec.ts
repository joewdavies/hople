import { expect, test } from '@playwright/test';

test('switching language, kept after a reload, and the legend', async ({
  page,
}) => {
  await page.route('**/games.json', (r) => r.fulfill({ json: { games: [] } }));
  await page.goto('./?route=1');
  const legend = page.getByText('Your route', { exact: true });
  await expect(legend).toHaveCount(0);
  await page.getByRole('button', { name: 'Change language' }).click();
  await page.getByRole('menuitem', { name: 'Deutsch' }).click();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
  const input = page.getByRole('combobox', { name: 'Stadt' });
  await expect(input).toHaveAttribute(
    'placeholder',
    'Beliebige Stadt eingeben',
  );

  await input.fill('Seville');
  await input.press('Enter');
  await page.getByRole('button', { name: 'Aufgeben' }).click();
  await page
    .getByRole('dialog', { name: 'Aufgeben?' })
    .getByRole('button', { name: 'Aufgeben' })
    .click();
  await expect(page.getByText('Deine Route', { exact: true })).toBeVisible();
  await expect(page.getByText('Kürzeste Route', { exact: true })).toBeVisible();
});
