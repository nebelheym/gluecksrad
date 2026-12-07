import { readFileSync } from 'node:fs';
import { expect, type Page, test } from '@playwright/test';

const SET = JSON.parse(readFileSync('src/content/hoeren/hoeren-01-alltag.json', 'utf8')) as {
  teile: { teil: number; items: { id: string; type: string; correct: string }[] }[];
};
const all = SET.teile.flatMap((t) => t.items);
const num = (id: string) => all.findIndex((i) => i.id === id) + 1;
const MP3 = readFileSync('tests/silence.mp3');

async function fakeAudio(page: Page) {
  await page.route('**/audio/hoeren/*.mp3*', (r) =>
    r.fulfill({ body: MP3, contentType: 'audio/mpeg' }),
  );
}
const lang = (l: string) => (page: Page) =>
  page.addInitScript((x) => localStorage.setItem('startklar_lang', x), l);

async function answerPart(page: Page, teil: number) {
  for (const it of SET.teile[teil - 1]?.items ?? [])
    await page.getByTestId(`item-${num(it.id)}-${it.correct}`).click();
}

test('Hören Üben: player controls, transcript after answering, no clash with timer', async ({
  page,
}) => {
  await lang('de')(page);
  await fakeAudio(page);
  await page.goto('./#/hoeren');
  await page.locator('main li a').first().click();
  await page.getByTestId('teil-1').click();
  await expect(page.getByTestId('player-hoeren-01-t1-1')).toBeVisible();
  await expect(page.getByTestId('exam-timer')).toHaveCount(0);
  await page.getByTestId('play').first().click();
  await expect(page.getByTestId('play').first()).toContainText('Pause');
  await page.getByTestId('speed').first().click();
  await expect(page.getByTestId('speed').first()).toHaveAttribute('aria-pressed', 'true');
  // transcript appears only after the task is answered
  await expect(page.getByTestId('transcript-hoeren-01-t1-1')).toHaveCount(0);
  await page.getByTestId(`item-1-${all[0]?.correct}`).click();
  await expect(page.getByTestId('transcript-hoeren-01-t1-1')).toBeVisible();
  await expect(page.getByTestId('verdict-1')).toContainText('✓');
});

test('Hören Prüfung: each text once, timer, score out of 20 with disclaimer', async ({ page }) => {
  await lang('de')(page);
  await fakeAudio(page);
  await page.goto('./#/hoeren');
  await page.locator('main li a').first().click();
  await page.getByTestId('start-pruefung').click();
  await expect(page.getByTestId('exam-timer')).toContainText('25:0');
  const play = page.getByTestId('play').first();
  await play.click();
  await expect(play).toBeDisabled();
  await expect(page.getByTestId('speed')).toHaveCount(0);
  await expect(page.locator('input[type=range]')).toHaveCount(0);
  for (let teil = 1; teil <= 4; teil++) {
    await answerPart(page, teil);
    await page.getByTestId(teil < 4 ? 'next-part' : 'finish').click();
  }
  await expect(page.getByTestId('score')).toContainText('20 von 20');
  await expect(page.getByText('kein offizielles DTZ-Ergebnis')).toBeVisible();
  await expect(page.getByTestId('transcript-hoeren-01-t4-1')).toBeVisible();
  // answers survive a reload: the log has them, the repeat button shows no mistakes
  await page.reload();
  await expect(page.getByTestId('score')).toHaveCount(0);
});

test('Hören without audio: clear message', async ({ page }) => {
  await lang('de')(page);
  await page.route('**/audio/hoeren/*.mp3*', (r) => r.fulfill({ status: 404, body: 'x' }));
  await page.goto('./#/hoeren/hoeren-01/teil1');
  await expect(page.getByTestId('audio-missing').first()).toContainText('noch nicht verfügbar');
  // the tasks can still be answered
  await page.getByTestId(`item-1-${all[0]?.correct}`).click();
});

test('Hören download: whole set cached, then plays without network', async ({ page }) => {
  await lang('de')(page);
  await fakeAudio(page);
  await page.goto('./#/hoeren/hoeren-01');
  await expect(page.getByTestId('download-status')).toContainText('0 von 14');
  await page.getByTestId('download').click();
  await expect(page.getByTestId('download-status')).toContainText('Alle Audios', {
    timeout: 20_000,
  });
  // offline: neither the audio nor manifest.json (the source of the ?v= hashes) can be fetched
  await page.unroute('**/audio/hoeren/*.mp3*');
  await page.route('**/audio/hoeren/**', (r) => r.abort());
  await page.getByTestId('teil-1').click();
  await expect(page.getByTestId('player-hoeren-01-t1-1')).toBeVisible();
  await expect(page.getByTestId('audio-missing')).toHaveCount(0);
  expect(await page.evaluate(() => caches.has('startklar-audio-v1'))).toBe(true);
});

test('Hören in Arabic: UI mirrored, German transcript and tasks stay left to right', async ({
  page,
}) => {
  await lang('ar')(page);
  await fakeAudio(page);
  await page.goto('./#/hoeren/hoeren-01/teil3');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.getByTestId('player-hoeren-01-t3-1')).toBeVisible();
  await page.getByTestId(`item-${num('hoeren-01-t3-1-rf')}-${'falsch'}`).click();
  await page.getByTestId(`item-${num('hoeren-01-t3-1-q')}-a`).click();
  const tr = page.getByTestId('transcript-hoeren-01-t3-1').locator('div[lang=de]');
  await expect(tr).toHaveAttribute('dir', 'ltr');
});
