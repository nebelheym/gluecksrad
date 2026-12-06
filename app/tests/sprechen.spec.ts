import { expect, test } from '@playwright/test';

const OLD = JSON.stringify({
  v: 5,
  sound: false,
  excludeWheel: true,
  activeId: 'id_c1',
  classes: [
    {
      id: 'id_c1',
      name: 'Kurs A2',
      students: ['Mia', 'Lena', 'Omar', 'Yusuf', 'Anna', 'Ben', 'Eva'].map((name, i) => ({
        id: `id_s${i}`,
        name,
        present: true,
      })),
      history: [],
      wheelExcl: [],
    },
  ],
});

test.beforeEach(async ({ page }) => {
  await page.addInitScript((old) => {
    if (!localStorage.getItem('gluecksrad_v5')) localStorage.setItem('gluecksrad_v5', old);
    if (!localStorage.getItem('startklar_lang')) localStorage.setItem('startklar_lang', 'de');
  }, OLD);
});

test('Teil 1: wheel draws a pair, six points, Zusatzfragen differ, timer runs', async ({
  page,
}) => {
  await page.goto('./#/sprechen/1');
  await expect(page.getByText('Ohne Partner')).toBeVisible(); // 7 people: one is left over
  await page.getByRole('button', { name: /RAD DREHEN/ }).click();
  await expect(page.getByText('Dran sind:')).toBeVisible({ timeout: 15000 });
  for (const point of ['Name', 'Geburtsort', 'Wohnort', 'Arbeit/Beruf', 'Familie', 'Sprachen']) {
    await expect(page.getByRole('listitem').filter({ hasText: point }).first()).toBeVisible();
  }

  const extra = page.getByRole('button', { name: 'Zusatzfrage' });
  const seen = new Set<string>();
  for (let i = 0; i < 3; i++) {
    await extra.click();
    const text = await page.locator('p[lang="de"]').first().textContent();
    seen.add(text ?? '');
  }
  expect(seen.size).toBe(3);

  // timer: Space starts it
  await page.keyboard.press('Space');
  await page.waitForTimeout(1300);
  const digits = await page
    .locator('p[dir="ltr"]')
    .filter({ hasText: /^\d:\d\d$/ })
    .first()
    .textContent();
  expect(digits).not.toBe('0:00');
});

test('Teil 1 in Arabic: mirrored UI, German content stays left-to-right', async ({
  page,
}, testInfo) => {
  await page.addInitScript(() => localStorage.setItem('startklar_lang', 'ar'));
  await page.goto('./#/sprechen/1');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await page
    .getByRole('button', { name: /أدِر العجلة/ })
    .first()
    .click();
  await expect(page.getByText('الدور على:')).toBeVisible({ timeout: 15000 });
  await expect(page.locator('ul[lang="de"]')).toHaveAttribute('dir', 'ltr');
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  await page.screenshot({ path: testInfo.outputPath('teil1-ar.png'), fullPage: true });
});

test('Teil 2: a pair gets two different photos of one theme; photos load; timer zones', async ({
  page,
}, testInfo) => {
  await page.goto('./#/sprechen/2');
  await page.getByRole('button', { name: /RAD DREHEN/ }).click();
  await expect(page.getByText('Dran sind:')).toBeVisible({ timeout: 15000 });
  const imgs = page.locator('ul > li img');
  await expect(imgs).toHaveCount(2);
  const srcs = await imgs.evaluateAll((els) => els.map((e) => (e as HTMLImageElement).src));
  expect(new Set(srcs).size).toBe(2);
  const themes = new Set(srcs.map((s) => s.split('/images/')[1]?.split('/')[0]));
  expect(themes.size).toBe(1);
  // the photos really loaded (served from ../images in preview)
  await expect
    .poll(() =>
      imgs.evaluateAll((els) => els.every((e) => (e as HTMLImageElement).naturalWidth > 0)),
    )
    .toBe(true);
  await expect(page.getByText(/Foto: .* \/ Pixabay/).first()).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('teil2.png'), fullPage: true });

  await page.getByRole('button', { name: 'Neue Fotos' }).click();
  await expect(imgs).toHaveCount(2);

  // stopping the timer writes the session log
  await page.keyboard.press('Space');
  await page.waitForTimeout(1200);
  await page.getByRole('button', { name: 'Stopp' }).click();
  await expect(
    page
      .getByRole('listitem')
      .filter({ hasText: /\d:\d\d$/ })
      .first(),
  ).toBeVisible();
});

test('Teil 2 single mode shows one photo', async ({ page }) => {
  await page.goto('./#/sprechen/2');
  await page.getByText('Einzeln').click();
  await page.getByRole('button', { name: /RAD DREHEN/ }).click();
  await expect(page.getByText('Dran sind:')).toBeVisible({ timeout: 15000 });
  await expect(page.locator('ul > li img')).toHaveCount(1);
});
