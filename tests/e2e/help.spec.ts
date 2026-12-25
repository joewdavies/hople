import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test('Help teaches the game with a practice round', async ({ page }) => {
  await page.goto('./');
  await page.getByRole('button', { name: 'Help & About' }).tap();
  const help = page.getByRole('dialog', { name: 'Help & About' });
  const status = help.getByRole('status');
  const pick = (name: string) => help.getByRole('button', { name }).tap();
  await expect(status).toHaveText('Tap a city inside the circle.');
  await expect(help.locator('canvas')).toBeVisible();

  await pick('Marseille');
  await expect(status).toContainText('Too far!');
  await pick('Barcelona');
  await expect(status).toContainText('The circle moves with you');
  await pick('Paris');
  await expect(status).toContainText('Too far!');
  await pick('Marseille');
  await expect(status).toContainText('Rome is inside the circle');
  const { violations } = await new AxeBuilder({ page })
    .include('.hople-practice')
    .analyze();
  expect(violations).toEqual([]);

  await expect(help.getByRole('button', { name: 'Try again' })).toBeFocused();
  await pick('Try again');
  await expect(status).toHaveText('Tap a city inside the circle.');

  // The day's own round knows nothing of it.
  await page.keyboard.press('Escape');
  await expect(help).toHaveCount(0);
  await expect(page.getByText('not just capitals.')).toBeVisible();
});
