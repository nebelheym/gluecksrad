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
      students: ['Mia', 'Lena', 'Omar', 'Yusuf'].map((name, i) => ({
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

test('old data is imported, the wheel spins, old keys stay untouched', async ({ page }) => {
  await page.goto('./#/wheel');
  await expect(page.getByRole('combobox', { name: 'Klasse / Kurs' })).toHaveValue('id_c1');
  await expect(page.getByRole('listitem').filter({ hasText: 'Omar' })).toBeVisible();
  await page.getByRole('button', { name: /RAD DREHEN/ }).click();
  await expect(page.getByText('An die Tafel kommt')).toBeVisible({ timeout: 15000 });

  const { oldRaw, state } = await page.evaluate(() => ({
    oldRaw: localStorage.getItem('gluecksrad_v5'),
    state: JSON.parse(localStorage.getItem('startklar_v1') ?? 'null'),
  }));
  expect(JSON.parse(oldRaw ?? '').classes[0].history).toEqual([]); // not written by the new app
  expect(state.deviceId).toBeTruthy();
  expect(state.classes[0].history).toHaveLength(1);
  expect(state.classes[0].wheelExcl).toHaveLength(1);

  await page.reload();
  const again = await page.evaluate(
    () => JSON.parse(localStorage.getItem('startklar_v1') ?? '').deviceId,
  );
  expect(again).toBe(state.deviceId);
});

test('wheel page in Arabic: mirrored layout, no horizontal overflow', async ({
  page,
}, testInfo) => {
  await page.addInitScript(() => localStorage.setItem('startklar_lang', 'ar'));
  await page.goto('./#/wheel');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('canvas')).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  await page.screenshot({ path: testInfo.outputPath('wheel-ar.png'), fullPage: true });
});

test('paste a list of names and rename a student', async ({ page }) => {
  await page.goto('./#/wheel');
  await page.getByRole('button', { name: 'Liste einfügen' }).click();
  await page.locator('dialog textarea').fill('Zora, Yusra\nZora\nXaver');
  await page.getByRole('button', { name: 'Hinzufügen' }).click();
  await expect(page.getByText('3 Namen hinzugefügt.')).toBeVisible();
  await page.getByRole('button', { name: /Umbenennen: Xaver/ }).click();
  await page.locator('dialog input').fill('Xaviera');
  await page.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect(page.getByText('Xaviera')).toBeVisible();
});

test('confetti after a draw, but not with reduced motion (unless "always full animation")', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./#/wheel');
  await page.getByRole('button', { name: /RAD DREHEN/ }).click();
  await expect(page.getByText(/An die Tafel kommt/)).toBeVisible({ timeout: 15000 });
  await expect(page.locator('body > canvas[aria-hidden=true]')).toHaveCount(0);

  await page.getByRole('button', { name: /Immer volle Animation/ }).click();
  await page
    .getByRole('button', { name: /Im Rad lassen|Als „aufgerufen“/ })
    .first()
    .click()
    .catch(() => {});
  await page.getByRole('button', { name: /RAD DREHEN/ }).click();
  await expect(page.locator('body > canvas[aria-hidden=true]')).toHaveCount(1, { timeout: 15000 });
});

test('backup file: save and load classes again', async ({ page }) => {
  await page.goto('./#/wheel');
  const [dl] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Sicherung speichern' }).click(),
  ]);
  expect(dl.suggestedFilename()).toMatch(/^startklar-backup-\d{4}-\d\d-\d\d\.json$/);
  const path = await dl.path();
  await page.getByTestId('backup-file').setInputFiles(path);
  await expect(page.getByText('1 Klasse(n) aus der Sicherung geladen.')).toBeVisible();
});

test('share a class by link and import it (plain and with password)', async ({ page, context }) => {
  await page.goto('./#/wheel');
  await page.getByRole('button', { name: /Klasse teilen/ }).click();
  await page.getByRole('button', { name: 'Link erstellen' }).click();
  const link = await page.locator('dialog textarea').inputValue();
  expect(link).toContain('#c=');
  await page.getByRole('button', { name: 'OK' }).click();

  const other = await context.newPage();
  await other.goto(link);
  await expect(other.getByText(/wird als neue Klasse hinzugefügt/)).toBeVisible();
  await other.getByRole('button', { name: 'Importieren', exact: true }).click();
  await expect(other.getByText(/importiert\./)).toBeVisible();
  expect(other.url()).toContain('#/wheel');

  // with a password
  await page.getByRole('button', { name: /Klasse teilen/ }).click();
  await page.locator('dialog input').fill('geheim');
  await page.getByRole('button', { name: 'Link erstellen' }).click();
  const enc = await page.locator('dialog textarea').inputValue();
  expect(enc).toContain('#e=');
  await page.getByRole('button', { name: 'OK' }).click();
  const third = await context.newPage();
  await third.goto(enc);
  await third.locator('dialog input').fill('falsch');
  await third.getByRole('button', { name: 'OK' }).click();
  await expect(third.getByText(/Falsches Passwort/)).toBeVisible();
  await third.locator('dialog input').fill('geheim');
  await third.getByRole('button', { name: 'OK' }).click();
  await expect(third.getByText(/wird als neue Klasse hinzugefügt/)).toBeVisible();
});

test('whole class is split into pairs and fours in one slot-machine run', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./#/wheel');
  await page.getByRole('tab', { name: 'Paare & Gruppen' }).click();
  await page.getByRole('button', { name: /GANZE GRUPPE/ }).click();
  await expect(page.getByTestId('split-group')).toHaveCount(2);
  await page.getByRole('combobox', { name: 'Gruppengröße' }).selectOption('4');
  await page.getByRole('button', { name: /GANZE GRUPPE/ }).click();
  await expect(page.getByTestId('split-group')).toHaveCount(1);
  for (const n of ['Mia', 'Lena', 'Omar', 'Yusuf'])
    await expect(page.getByTestId('split-group').getByText(n)).toBeVisible();
});

test('header switch Allein/Gruppe changes the home tiles', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('startklar_teacher_mode', '1'));
  await page.goto('./#/');
  await expect(page.getByRole('link', { name: /Lesen/ }).first()).toBeVisible();
  await page.getByTestId('use-group').click();
  await expect(page.getByRole('link', { name: /Lesen/ })).toHaveCount(0);
  await expect(page.getByRole('link', { name: /Glücksrad|Rad/ }).first()).toBeVisible();
});
