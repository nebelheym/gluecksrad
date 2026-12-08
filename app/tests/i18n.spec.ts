import { expect, test } from '@playwright/test';

test('Arabic is right-to-left, uses Noto Sans Arabic and works offline', async ({
  page,
  context,
}, testInfo) => {
  await page.addInitScript(() => localStorage.setItem('startklar_lang', 'ar'));
  await page.goto('./');
  const html = page.locator('html');
  await expect(html).toHaveAttribute('dir', 'rtl');
  await expect(html).toHaveAttribute('lang', 'ar');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('ماذا تريد أن تفعل؟');
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => document.fonts.check('16px "Noto Sans Arabic"', 'ع'))).toBe(
    true,
  );
  await page.screenshot({ path: testInfo.outputPath('ar.png') });

  // The service worker caches everything on the first visit.
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('ماذا تريد أن تفعل؟');
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => document.fonts.check('16px "Noto Sans Arabic"', 'ع'))).toBe(
    true,
  );
});

test('language switch changes the UI and is remembered; projector mode scales', async ({
  page,
}) => {
  await page.addInitScript(
    () => localStorage.getItem('startklar_lang') ?? localStorage.setItem('startklar_lang', 'de'),
  );
  await page.goto('./');
  // students see neither group mode nor projector mode; they appear after the teacher code was entered
  await expect(page.getByTestId('use-group')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Beamer-Modus|Режим проектора/ })).toHaveCount(0);
  await page.evaluate(() => localStorage.setItem('startklar_teacher_mode', '1'));
  await page.reload();
  await page.getByTestId('use-group').click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Was möchtest du tun?');
  await page.getByRole('combobox').selectOption('ru');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Что будем делать?');
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Что будем делать?');
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');

  const before = await page.evaluate(() => getComputedStyle(document.documentElement).fontSize);
  expect(before).toBe('14px');
  await page.getByRole('button', { name: /Beamer-Modus|Режим проектора/ }).click();
  await expect(page.locator('html')).toHaveAttribute('data-scale', 'projector');
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize)).toBe(
    '21px',
  );
});
