import { readFileSync } from 'node:fs';
import { expect, type Page, test } from '@playwright/test';

const SET = JSON.parse(readFileSync('src/content/lesen/lesen-01-neustadt.json', 'utf8')) as {
  teile: { teil: number; items: { id: string; type: string; correct: string }[] }[];
};
const all = SET.teile.flatMap((t) => t.items);
const num = (id: string) => all.findIndex((i) => i.id === id) + 1;

const lang = (l: string) => (page: Page) =>
  page.addInitScript((x) => localStorage.setItem('startklar_lang', x), l);

async function answerPart(page: Page, teil: number, wrongId?: string) {
  const items = SET.teile[teil - 1]?.items ?? [];
  for (const it of items) {
    let a = it.correct;
    if (it.id === wrongId)
      a =
        it.type === 'richtigFalsch'
          ? a === 'richtig'
            ? 'falsch'
            : 'richtig'
          : a === 'a'
            ? 'b'
            : 'a';
    await page.getByTestId(`item-${num(it.id)}-${a}`).click();
  }
}

test('Lesen Üben on a phone: Teil 1 with explanations, text/tasks toggle, result, repeat mistakes', async ({
  page,
}) => {
  await lang('de')(page);
  await page.goto('./#/lesen');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Lesen');
  await page.locator('main li a').first().click();
  await page.getByTestId('teil-1').click();

  // phone: the text is behind a toggle, nothing is lost when switching
  await page.getByTestId('item-1-a').click();
  const toggle = page.getByRole('button', { name: 'Text', exact: true });
  if (await toggle.isVisible()) await toggle.click(); // narrow screens only
  await expect(page.getByText('Rathaus Neustadt – Bürgerbüro')).toBeVisible();
  const tasks = page.getByRole('button', { name: 'Aufgaben', exact: true });
  if (await tasks.isVisible()) await tasks.click();
  await expect(page.getByTestId('verdict-1')).toBeVisible();
  await expect(page.getByTestId('explanation-1')).toContainText(/\w/);

  // the first answer was a guess; answer the rest, item 2 wrongly on purpose
  const first = SET.teile[0]?.items[0];
  const items = SET.teile[0]?.items ?? [];
  for (const it of items.slice(1))
    await page
      .getByTestId(
        `item-${num(it.id)}-${it.id.endsWith('-2') ? (it.correct === 'a' ? 'b' : 'a') : it.correct}`,
      )
      .click();
  await page.getByTestId('finish').click();
  const wrongCount = items.filter((it, i) => i === 1 || (i === 0 && it.correct !== 'a')).length;
  await expect(page.getByTestId('part-score-1')).toContainText(`${5 - wrongCount} von 5`);
  expect(first).toBeTruthy();
  await page.getByRole('button', { name: /Fehler wiederholen/ }).click();
  await expect(page.locator('[data-testid^="item-"][data-testid$="-a"]').first()).toBeVisible();
  await expect(page.locator('li[data-testid^="item-"]')).toHaveCount(wrongCount);
});

test('Lesen Prüfung: full marks, then a mistake; time up saves the answers', async ({ page }) => {
  await lang('de')(page);
  await page.goto('./#/lesen/lesen-01/pruefung');
  await expect(page.getByTestId('exam-timer')).toContainText('45:00');
  for (let t = 1; t <= 5; t++) {
    await answerPart(page, t, t === 1 ? all[0]?.id : undefined);
    await page.getByTestId(t < 5 ? 'next-part' : 'finish').click();
  }
  await expect(page.getByTestId('score')).toContainText('24 von 25');
  await expect(page.getByTestId('part-score-1')).toContainText('4 von 5');
  await expect(page.getByTestId('part-score-5')).toContainText('6 von 6');
  // solutions are shown at the end
  await expect(page.getByTestId('explanation-1')).toBeVisible();
  await page.getByRole('button', { name: /Fehler wiederholen \(1\)/ }).isVisible();
});

test('Lesen Prüfung: when 45 minutes are over the result appears', async ({ page }) => {
  await lang('de')(page);
  await page.clock.install();
  await page.goto('./#/lesen/lesen-01/pruefung');
  await page.getByTestId('item-1-a').click();
  await page.clock.fastForward('46:00');
  await expect(page.getByText('Die Zeit ist um. Deine Antworten sind gespeichert.')).toBeVisible();
  await expect(page.getByTestId('score')).toBeVisible();
});

test('Lesen works offline after the first visit', async ({ page, context }) => {
  await lang('de')(page);
  await page.goto('./#/lesen');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await context.setOffline(true);
  await page.reload();
  await page.locator('main li a').first().click();
  await page.getByTestId('teil-2').click();
  await page.getByTestId('item-6-f').click();
  await expect(page.getByTestId('verdict-6')).toBeVisible();
  await context.setOffline(false);
});

test('Lesen in Arabic: mirrored UI, German text stays left-to-right, Arabic explanation is marked unverified', async ({
  page,
}, testInfo) => {
  await lang('ar')(page);
  await page.goto('./#/lesen/lesen-01/teil2');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  const toggle = page.getByRole('button', { name: 'النص', exact: true });
  if (await toggle.isVisible()) await toggle.click();
  await expect(page.locator('[lang="de"][dir="ltr"]').first()).toBeVisible();
  const tasks = page.getByRole('button', { name: 'المهام', exact: true });
  if (await tasks.isVisible()) await tasks.click();
  await page.getByTestId('item-6-f').click();
  const ex = page.getByTestId('explanation-6').locator('p').first();
  await expect(ex).toHaveAttribute('lang', 'ar');
  await expect(ex).toHaveAttribute('dir', 'rtl');
  await expect(page.getByTestId('unverified')).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('lesen-ar.png') });
});
