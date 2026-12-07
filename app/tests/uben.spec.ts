import { expect, test } from '@playwright/test';

const lang = (l: string) => (page: import('@playwright/test').Page) =>
  page.addInitScript((x) => localStorage.setItem('startklar_lang', x), l);

test('Üben on a phone: play a set, explanations, summary, repeat mistakes, offline, reload keeps the log', async ({
  page,
  context,
}) => {
  await lang('de')(page);
  await page.goto('./#/uben');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Üben');
  await expect(page.getByTestId('set-card').nth(3)).toBeVisible();
  await expect(page.getByTestId('topic-soon').first()).toBeVisible();
  await page.getByTestId('level-a1-1').click();
  await expect(page.getByTestId('set-card')).toHaveCount(0);
  await expect(page.getByTestId('topic-soon').first()).toHaveText('Kommt bald');
  await page.getByTestId('level-a2-2').click();
  await page.evaluate(() => navigator.serviceWorker.ready);

  await page.getByTestId('set-card').getByRole('link').first().click();
  for (let i = 0; i < 30; i++) {
    await page.getByTestId('opt-0').click();
    await expect(page.getByTestId('verdict')).toBeVisible();
    await expect(page.getByTestId('explanation')).toContainText(/\w/);
    await page.getByTestId('next').click();
  }
  const score = page.getByTestId('score');
  await expect(score).toContainText('von 30 richtig');
  const repeat = page.getByRole('button', { name: /Fehler wiederholen/ });
  const m = /\((\d+)\)/.exec((await repeat.textContent()) ?? '');
  const mistakes = Number(m?.[1] ?? 0);
  expect(mistakes).toBeGreaterThan(0);
  await repeat.click();
  await expect(page.getByText(`Frage 1 von ${mistakes}`)).toBeVisible();

  // reload: the log is still there
  await page.goto('./#/uben');
  await page.reload();
  await expect(page.getByTestId('attempt-count')).toHaveText('30 Antworten gespeichert');
  await expect(page.getByTestId('set-card').first()).toContainText('von 30 richtig');

  // offline after the first visit
  await context.setOffline(true);
  await page.reload();
  await page.getByTestId('set-card').getByRole('link').nth(1).click();
  await page.getByTestId('opt-1').click();
  await expect(page.getByTestId('explanation')).toBeVisible();
  await context.setOffline(false);
});

test('Russian UI shows the Russian explanation with an unverified mark', async ({ page }) => {
  await lang('ru')(page);
  await page.goto('./#/uben/a2-03');
  await page.getByTestId('opt-0').click();
  await expect(page.getByTestId('explanation')).toHaveAttribute('data-testid', 'explanation');
  await expect(page.getByTestId('explanation').locator('p').first()).toHaveAttribute('lang', 'ru');
  await expect(page.getByTestId('unverified')).toHaveText('перевод не проверен');
});

test('Arabic UI is mirrored, German content stays left-to-right inside the Arabic explanation', async ({
  page,
}, testInfo) => {
  await lang('ar')(page);
  await page.goto('./#/uben/a2-03');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.getByTestId('qtext')).toHaveAttribute('dir', 'ltr');
  await expect(page.getByTestId('qtext')).toHaveAttribute('lang', 'de');
  await page.getByTestId('opt-0').click();
  const p = page.getByTestId('explanation').locator('p').first();
  await expect(p).toHaveAttribute('lang', 'ar');
  await expect(p).toHaveAttribute('dir', 'rtl');
  // QST-05.4: German words inside the Arabic text are marked left-to-right
  await expect(p.locator('span[lang="de"][dir="ltr"]').first()).toBeVisible();
  await expect(page.getByTestId('unverified')).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('uben-ar.png') });
});

test('"Delete all my data" clears the log and keeps gluecksrad_* keys', async ({ page }) => {
  await lang('de')(page);
  await page.goto('./#/uben/a2-01');
  await page.evaluate(() => localStorage.setItem('gluecksrad_v5', '{"v":5}'));
  await page.getByTestId('opt-0').click();
  await page.getByTestId('next').click();
  await page.goto('./#/uben');
  await page.reload();
  await expect(page.getByTestId('attempt-count')).toHaveText('1 Antworten gespeichert');

  await page.getByRole('button', { name: /Alle meine Daten/ }).click();
  await page.getByRole('button', { name: 'Alles löschen' }).click();
  await expect(page.getByTestId('attempt-count')).toHaveText('0 Antworten gespeichert');
  expect(await page.evaluate(() => localStorage.getItem('gluecksrad_v5'))).toBe('{"v":5}');
});

test('game look: XP and streak appear on the home screen after answering', async ({ page }) => {
  await lang('de')(page);
  await page.goto('./#/');
  await expect(page.getByTestId('stat-pills')).toHaveCount(0);
  await page.goto('./#/uben/a2-03');
  await page.getByTestId('opt-0').click();
  await expect(page.getByTestId('verdict')).toBeVisible();
  await page.goto('./#/');
  await expect(page.getByTestId('stat-pills')).toBeVisible();
  await expect(page.getByRole('img', { name: 'Tage in Folge: 1' })).toBeVisible();
});
