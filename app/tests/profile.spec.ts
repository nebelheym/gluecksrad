import { expect, test } from '@playwright/test';

test('PRF-01/02/03: nickname and fox, achievements appear after a test, profile survives reload', async ({
  page,
}, testInfo) => {
  await page.addInitScript(() => localStorage.setItem('startklar_lang', 'de'));
  await page.goto('./#/');
  await page.getByTestId('profile-chip').click();
  await expect(page.getByTestId('profile-nick')).toHaveText('Flinki-Fan');
  await expect(page.getByTestId('ach-first')).toHaveAttribute('data-done', 'false');

  await page.getByTestId('nick-input').fill('Sternfuchs mit sehr langem Namen');
  await page.getByTestId('avatar-5').click();
  await expect(page.getByTestId('profile-nick')).toHaveText('Sternfuchs mit sehr');
  await page.reload();
  await expect(page.getByTestId('profile-nick')).toHaveText('Sternfuchs mit sehr');
  await expect(page.getByTestId('avatar-5')).toHaveAttribute('aria-pressed', 'true');

  // PRF-03: a short topic run unlocks "first" on its result screen
  await page.goto('./#/uben/l/b1-1-l01/wortschatz');
  for (let i = 0; i < 20; i++) {
    if ((await page.getByTestId('score').count()) > 0) break;
    if ((await page.getByTestId('rights').count()) > 0) {
      const n = await page.locator('[data-testid^="left-"]').count();
      for (let k = 0; k < n; k++)
        await page.getByTestId('rights').getByRole('button').nth(k).click();
    } else await page.getByTestId('bank').getByRole('button').first().click();
    await page.getByTestId('check').click();
    await page.getByTestId('next').click();
  }
  await expect(page.getByTestId('new-achievements')).toContainText('Erster Schritt');
  await page.screenshot({ path: testInfo.outputPath('result-achievement.png') });

  await page.goto('./#/profile');
  await expect(page.getByTestId('ach-first')).toHaveAttribute('data-done', 'true');
  await page.screenshot({ path: testInfo.outputPath('profile.png'), fullPage: true });
});
