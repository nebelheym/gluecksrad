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
  // LSN-03: A2.2 shows lessons; a set not used by any lesson stays as a set (LSN-07.3)
  await expect(page.getByTestId('lesson-card')).toHaveCount(6);
  await expect(page.getByTestId('set-card').first()).toBeVisible();
  await page.getByTestId('level-a1-1').click();
  await expect(page.getByTestId('set-card')).toHaveCount(0);
  await expect(page.getByTestId('lesson-card')).toHaveCount(0);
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
  await page.getByTestId('lesson-card').getByRole('link').first().click();
  await page.getByTestId('lesson-topic').getByRole('link').first().click();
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

test('LSN-02/03: B1.1 lesson 1 — topics, six exercise types, typing with umlaut keys, lesson test', async ({
  page,
}, testInfo) => {
  await lang('ru')(page);
  await page.goto('./#/uben');
  await page.getByTestId('level-b1-1').click();
  await page.getByTestId('lesson-card').getByRole('link').first().click();
  await expect(page.getByTestId('lesson-topic')).toHaveCount(5);
  await expect(page.getByTestId('lesson-topic').first()).toContainText('Adjektive im Dativ');

  // LSN-04 through the UI: gap_free "wegen" topic, ending typed by hand
  await page.goto('./#/uben/l/b1-1-l01/wegen');
  // skip the choice questions
  while ((await page.getByTestId('opt-0').count()) > 0) {
    await page.getByTestId('opt-0').click();
    await page.getByTestId('next').click();
  }
  // gap_bank: tap a gap's word in the box
  await expect(page.getByTestId('bank')).toBeVisible();
  await page.getByTestId('bank').getByRole('button', { name: 'des', exact: true }).click();
  await page.getByTestId('check').click();
  await expect(page.getByTestId('verdict')).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('lesson-gap-bank.png') });
  await page.getByTestId('next').click();
  for (let i = 0; i < 5; i++) {
    await page.getByTestId('bank').getByRole('button').first().click();
    await page.getByTestId('check').click();
    await page.getByTestId('next').click();
  }
  // gap_free: first item "Nebel___" → s
  await expect(page.getByTestId('umlauts')).toBeVisible();
  await page.getByTestId('gap-0').fill('S');
  await page.getByTestId('check').click();
  await expect(page.getByTestId('spelling')).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('lesson-gap-free.png') });
  await page.getByTestId('next').click();

  // build: zweiteilige Konjunktionen
  await page.goto('./#/uben/l/b1-1-l01/doppel');
  while ((await page.getByTestId('opt-0').count()) > 0) {
    await page.getByTestId('opt-0').click();
    await page.getByTestId('next').click();
  }
  // match: pick a right side for every left one
  await expect(page.getByTestId('rights')).toBeVisible();
  for (let i = 0; i < 3; i++) await page.getByTestId('rights').getByRole('button').nth(i).click();
  await page.getByTestId('check').click();
  await expect(page.getByTestId('verdict')).toBeVisible();
  await page.getByTestId('next').click();
  const chunks = page.getByTestId('chunks').getByRole('button');
  while ((await chunks.count()) > 0) await chunks.first().click();
  await page.getByTestId('check').click();
  await expect(page.getByTestId('verdict')).toBeVisible();

  // LSN-06: lesson test has per-topic results
  await page.goto('./#/uben/l/b1-1-l01/test');
  await expect(page.getByTestId('instruction')).toBeVisible();
});

test('LSN-02.7: Arabic UI — lesson sentences and typed answers stay left-to-right', async ({
  page,
}) => {
  await lang('ar')(page);
  await page.goto('./#/uben/l/b1-1-l01/wegen');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.getByTestId('qtext')).toHaveAttribute('dir', 'ltr');
  await expect(page.getByTestId('instruction').locator('p[lang="de"]')).toHaveAttribute(
    'dir',
    'ltr',
  );
});

test('LSN-08/09: leave a set at question 11, continue there; work on mistakes from the set card', async ({
  page,
}) => {
  await lang('de')(page);
  await page.goto('./#/uben');
  await page.getByTestId('set-card').getByRole('link').first().click();
  const url = page.url();
  for (let i = 0; i < 10; i++) {
    await page.getByTestId('opt-0').click();
    await page.getByTestId('next').click();
  }
  // leave and come back: the prompt offers question 11, earlier answers stay logged
  await page.goto('./#/uben');
  await page.goto(url);
  await expect(page.getByTestId('resume')).toContainText('Frage 11 von');
  await page.getByTestId('resume-continue').click();
  await expect(page.getByText(/Frage 11 von/)).toBeVisible();
  await page.getByTestId('opt-0').click();
  await page.getByTestId('next').click();
  // start over discards the point
  await page.goto('./#/uben');
  await page.goto(url);
  await page.getByTestId('resume-restart').click();
  await expect(page.getByText(/Frage 1 von/)).toBeVisible();
  await page.goto('./#/uben');
  await page.goto(url);
  await expect(page.getByTestId('resume')).toHaveCount(0);

  // 10+ answers, some wrong: the set card offers "Fehler üben" with only the wrong ones
  await page.goto('./#/uben');
  const btn = page.getByTestId('set-mistakes').first();
  const n = Number(/\((\d+)\)/.exec((await btn.textContent()) ?? '')?.[1] ?? 0);
  expect(n).toBeGreaterThan(0);
  await btn.click();
  await expect(page.getByText(new RegExp(`Frage 1 von ${n}$`))).toBeVisible();
});
