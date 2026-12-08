import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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
  await expect(page.getByTestId('zone-tip')).toContainText('Beschreibe zuerst');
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

test('Teil 3: a pair gets a situation with points and Redemittel', async ({ page }) => {
  await page.goto('./#/sprechen/3');
  await page.getByRole('button', { name: /RAD DREHEN/ }).click();
  await expect(page.getByText('Dran sind:')).toBeVisible({ timeout: 15000 });
  await expect(page.getByText('Planen Sie gemeinsam:')).toBeVisible();
  await expect(page.locator('ol[lang]').first().locator('li')).not.toHaveCount(0);
  const red = page.getByText('Redemittel');
  await red.click();
  await expect(page.getByText('Wie wäre es mit …?')).toBeVisible();
});

for (const [n, expected] of [
  [7, [2, 2, 3]],
  [9, [2, 2, 2, 3]],
] as const) {
  test(`Teil 3 whole group: ${n} present are split into ${expected.join('+')}, each with its own situation`, async ({
    page,
  }) => {
    const names = Array.from({ length: n }, (_, i) => `Person${i + 1}`);
    await page.addInitScript(
      ({ names }) => {
        localStorage.setItem(
          'startklar_v1',
          JSON.stringify({
            v: 1,
            deviceId: 'd1',
            activeClassId: 'c1',
            settings: { excludeWheel: true, sound: false, timers: {}, noRepeat: true },
            classes: [
              {
                id: 'c1',
                createdAt: new Date().toISOString(),
                deviceId: 'd1',
                name: 'K',
                students: names.map((name: string, i: number) => ({
                  id: `s${i}`,
                  name,
                  present: true,
                })),
                history: [],
                wheelExcl: [],
                spoken: [],
              },
            ],
          }),
        );
      },
      { names },
    );
    await page.goto('./#/sprechen/3');
    await page.getByText('Ganze Gruppe').click();
    const cards = page.locator('main ul > li').filter({ hasText: /Paar #|Gruppe #/ });
    await expect(cards).toHaveCount(expected.length);
    const sizes = await cards.evaluateAll((els) =>
      els.map((e) => (e.querySelector('p')?.textContent ?? '').split('·').length).sort(),
    );
    expect(sizes).toEqual([...expected].sort());
    const titles = await cards.evaluateAll((els) =>
      els.map((e) => e.querySelector('h4')?.textContent),
    );
    expect(new Set(titles).size).toBe(expected.length);
  });
}

test('Sprechen works offline after the first visit; viewed photos stay available', async ({
  page,
  context,
}) => {
  await page.goto('./#/sprechen/2');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload(); // now the page is controlled by the service worker
  await page.getByRole('button', { name: /RAD DREHEN/ }).click();
  await expect(page.getByText('Dran sind:')).toBeVisible({ timeout: 15000 });
  const imgs = page.locator('ul > li img');
  await expect
    .poll(() =>
      imgs.evaluateAll((els) => els.every((e) => (e as HTMLImageElement).naturalWidth > 0)),
    )
    .toBe(true);
  const src = await imgs.first().evaluate((e) => (e as HTMLImageElement).src);
  await page.waitForTimeout(500); // let the service worker finish caching the photo

  await context.setOffline(true);
  await page.goto('./#/sprechen/1');
  await page.reload();
  await expect(page.getByText('Ohne Partner')).toBeVisible(); // the app and the content are there
  const cached = await page.evaluate(async (url) => (await fetch(url)).ok, src);
  expect(cached).toBe(true);
});

test('Sprechen in projector mode: nothing overflows, points and timer are big', async ({
  page,
}, testInfo) => {
  await page.addInitScript(() => {
    localStorage.setItem('startklar_teacher_mode', '1');
    localStorage.setItem('startklar_use', 'group');
  });
  await page.goto('./#/sprechen/1');
  await page.getByRole('button', { name: /Beamer-Modus|Режим проектора/ }).click();
  await expect(page.locator('html')).toHaveAttribute('data-scale', 'projector');
  await page
    .getByRole('button', { name: /RAD DREHEN/ })
    .first()
    .click();
  await expect(page.getByText('Dran sind:')).toBeVisible({ timeout: 15000 });
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  await page.screenshot({ path: testInfo.outputPath('teil1-projector.png'), fullPage: true });
});

test('Teil 2 text topics: no photos, own list is remembered', async ({ page }) => {
  await page.goto('./#/sprechen/2');
  await page.getByRole('button', { name: /RAD DREHEN/ }).click();
  await expect(page.getByText('Dran sind:')).toBeVisible({ timeout: 15000 });
  await page.getByLabel('Nur Text-Themen (ohne Foto)').check();
  await expect(page.locator('ul > li img')).toHaveCount(0);
  await page.getByRole('button', { name: 'Themenliste bearbeiten' }).click();
  await page.locator('dialog textarea').fill('Mein erstes Thema\nMein zweites Thema');
  await page.getByRole('button', { name: 'Speichern', exact: true }).click();
  await page
    .getByRole('button', { name: 'Thema ziehen' })
    .click()
    .catch(() => {});
  await expect(
    page
      .getByText('Noch 2 Themen in dieser Runde')
      .or(page.getByText('Noch 1 Themen in dieser Runde')),
  ).toBeVisible();
  const stored = await page.evaluate(
    () => JSON.parse(localStorage.getItem('startklar_v1') ?? '{}').settings.textTopics,
  );
  expect(stored).toEqual(['Mein erstes Thema', 'Mein zweites Thema']);
});

test('Teil 2 own pictures: load, appear as a theme, survive reload, can be removed', async ({
  page,
}) => {
  await page.goto('./#/sprechen/2');
  await page.getByRole('button', { name: /RAD DREHEN/ }).click();
  await expect(page.getByText('Dran sind:')).toBeVisible({ timeout: 15000 });
  await page.getByText('Eigene Bilder laden').first().click();
  // B4: the pictures are made by the test (the test used to need files prepared by hand)
  const dir = mkdtempSync(join(tmpdir(), 'own-'));
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64',
  );
  for (const f of ['a.png', 'b.png']) writeFileSync(join(dir, f), png);
  await page.getByTestId('own-files').setInputFiles([join(dir, 'a.png'), join(dir, 'b.png')]);
  await expect(page.getByText('2 Bild(er) in 1 Thema/Themen geladen.')).toBeVisible();
  await expect(page.locator('select option', { hasText: 'Eigene Bilder' })).toHaveCount(1);
  await page.reload();
  await page.getByRole('button', { name: /RAD DREHEN/ }).click();
  await expect(page.getByText('Dran sind:')).toBeVisible({ timeout: 15000 });
  await expect(page.locator('select option', { hasText: 'Eigene Bilder' })).toHaveCount(1);
  await page.getByText('Eigene Bilder laden').first().click();
  await page.getByRole('button', { name: /Bilder entfernen \(2\)/ }).click();
  await expect(page.locator('select option', { hasText: 'Eigene Bilder' })).toHaveCount(0);
});
