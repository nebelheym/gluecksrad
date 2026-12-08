import { expect, test } from '@playwright/test';

// A fresh visitor: no onboarding flag (the default test state has it set).
test.use({ storageState: { cookies: [], origins: [] } });

test('HLP-01: first visit offers nick, fox and Drive; everything can be skipped', async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem('startklar_lang', 'de'));
  await page.goto('./#/');
  await expect(page.getByTestId('welcome')).toBeVisible();
  await page.getByTestId('welcome-next').click();
  await page.getByTestId('welcome-nick').fill('Anna K');
  await page.getByTestId('welcome-fur-3').click();
  await page.getByTestId('welcome-next').click();
  // Drive step: skipped with "later"
  await page.getByRole('button', { name: 'Später' }).click();
  await page.getByTestId('welcome-done').click();
  await expect(page.getByTestId('welcome')).toBeHidden();
  await expect(page.getByTestId('profile-chip')).toContainText('Anna K');
  await page.reload();
  await expect(page.getByTestId('welcome')).toBeHidden();
});

test('HLP-01: "skip all" leaves the profile untouched and does not come back', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('startklar_lang', 'de'));
  await page.goto('./#/');
  await page.getByTestId('welcome-skip').click();
  await expect(page.getByTestId('welcome')).toBeHidden();
  expect(await page.evaluate(() => localStorage.getItem('startklar_profile'))).toBeNull();
  await page.reload();
  await expect(page.getByTestId('welcome')).toBeHidden();
});

test('HLP-02: the ? button opens a tour of six steps', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('startklar_lang', 'de');
    localStorage.setItem('startklar_onboarded', '1');
  });
  await page.goto('./#/');
  await page.getByTestId('help-button').click();
  await expect(page.getByTestId('help-tour')).toBeVisible();
  for (let i = 0; i < 5; i++) await page.getByTestId('help-next').click();
  await expect(page.getByTestId('help-body')).toContainText('Gruppe');
  await page.getByTestId('help-next').click();
  await expect(page.getByTestId('help-tour')).toBeHidden();
});

test('HLP-01: the wizard starts with the language; the browser language is preselected, Arabic flips to RTL', async ({
  page,
}) => {
  await page.goto('./#/');
  await expect(page.getByTestId('welcome-lang')).toBeVisible();
  await page.getByTestId('welcome-lang-ar').click();
  await expect(page.getByTestId('welcome-lang-ar')).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await page.getByTestId('welcome-lang-ru').click();
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  await expect(page.getByTestId('welcome')).toContainText('Добро пожаловать');
});
