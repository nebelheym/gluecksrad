import { expect, test } from '@playwright/test';

// PWA-02: service worker registers offline-capable shell; no update banner without a new version.
test('PWA-02: app starts with a service worker and no update banner', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect(page.getByRole('status')).toHaveCount(0);
});
