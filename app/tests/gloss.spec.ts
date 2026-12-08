import { expect, test } from '@playwright/test';

test('tap a word in a question: a bubble appears, the switch turns hints off', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('startklar_lang', 'ru'));
  await page.goto('./#/uben');
  await page.getByTestId('set-card').getByRole('link').first().click();
  const words = page.getByTestId('qtext').getByTestId('gloss-word');
  await expect(words.first()).toBeVisible();
  await words.first().click();
  await expect(page.getByTestId('gloss-bubble')).toBeVisible();
  await page.getByTestId('gloss-toggle').click();
  await expect(page.getByTestId('gloss-word')).toHaveCount(0);
});
