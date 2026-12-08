import { expect, test } from '@playwright/test';

const API = 'https://flinki-progress.flinki.workers.dev';

test('TPR-01/03/04: opt-in joins a group, sends aggregates only, stopping deletes on the server', async ({
  page,
}) => {
  const calls: { path: string; body: Record<string, unknown> }[] = [];
  await page.route(`${API}/**`, async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (req.method() === 'OPTIONS')
      return route.fulfill({
        status: 204,
        headers: {
          'access-control-allow-origin': '*',
          'access-control-allow-headers': 'content-type',
        },
      });
    calls.push({ path, body: JSON.parse(req.postData() ?? '{}') });
    await route.fulfill({
      status: 200,
      headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' },
      body: '{"ok":true}',
    });
  });
  await page.addInitScript(() => localStorage.setItem('startklar_lang', 'de'));
  await page.goto('./#/profile');

  // off by default: nothing was sent, and without a nickname there is no connect button
  expect(calls).toHaveLength(0);
  await expect(page.getByTestId('tpr-connect')).toHaveCount(0);
  await page.getByTestId('nick-input').fill('Anna');
  await page.getByTestId('tpr-connect').click();
  await expect(page.getByTestId('tpr-plate')).toContainText('Nicht gesendet');
  await page.getByLabel('Gruppencode').fill('abc234');
  // the plate needs an explicit tick before anything can be sent
  await expect(page.getByRole('button', { name: 'Ja, teilen' })).toBeDisabled();
  expect(calls).toHaveLength(0);
  await page.getByTestId('tpr-agree').check();
  await page.getByRole('button', { name: 'Ja, teilen' }).click();
  await expect(page.getByTestId('tpr-on')).toContainText('ABC234');

  const join = calls.find((c) => c.path === '/join');
  expect(join?.body).toMatchObject({ groupCode: 'ABC234', nick: 'Anna' });
  expect(String(join?.body.secret)).toMatch(/^[0-9a-f]{64}$/);
  // the first push follows the join asynchronously: wait for it instead of racing it
  await expect.poll(() => calls.some((c) => c.path === '/push')).toBe(true);
  const push = calls.find((c) => c.path === '/push');
  expect(Object.keys(push?.body ?? {}).sort()).toEqual(['groupCode', 'nick', 'secret', 'topics']);

  await page.getByRole('button', { name: 'Teilen beenden' }).click();
  await page.getByRole('button', { name: 'Beenden und löschen' }).click();
  await expect(page.getByTestId('tpr-connect')).toBeVisible();
  expect(calls.some((c) => c.path === '/me/delete')).toBe(true);
});

test('TPR-03.3: the teacher page lists nicks and topics', async ({ page }) => {
  await page.route(`${API}/**`, async (route) => {
    const h = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': 'content-type',
    };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: h });
    await route.fulfill({
      status: 200,
      headers: { ...h, 'content-type': 'application/json' },
      body: JSON.stringify({
        group: { code: 'ABC234', created: '2026-12-08', active: '2026-12-08' },
        members: [
          {
            nick: 'Anna',
            joined: '2026-12-08',
            active: '2026-12-08',
            topics: [
              { topicId: 'a2-01', attempts: 30, best: 90, last: 75, lastAt: '2026-12-08' },
              { topicId: 'b1-1-l01', attempts: 5, best: 60, last: 60, lastAt: '2026-12-08' },
              { topicId: 'lesen-01', attempts: 5, best: 60, last: 60, lastAt: '2026-12-08' },
              { topicId: 'hoeren-01', attempts: 5, best: 60, last: 60, lastAt: '2026-12-08' },
            ],
          },
        ],
      }),
    });
  });
  await page.addInitScript(() => localStorage.setItem('startklar_lang', 'de'));
  await page.goto('./#/teacher');
  await expect(page.getByTestId('use-group')).toHaveCount(0);
  await page.getByLabel('Gruppencode').fill('ABC234');
  await page.getByLabel('Lehrercode').fill('A'.repeat(20));
  await page.getByRole('button', { name: 'Öffnen' }).click();
  await expect(page.getByTestId('tpr-member')).toContainText('Anna');
  await expect(page.getByTestId('tpr-member')).toContainText('90%');
  await expect(page.getByTestId('tpr-level')).toContainText('A2');
  // readable names, never raw ids
  const text = (await page.getByTestId('tpr-member').innerText()) ?? '';
  expect(text).not.toMatch(/b1-1-l01|lesen-01|hoeren-01/);
  expect(text).toContain('Lesen · Satz 1');
  expect(text).toContain('Hören · Set 1');
  // results per test: who did it, average, who did not
  await page.getByTestId('tpr-tab-tests').click();
  await expect(page.getByTestId('tpr-tests')).toContainText('1 von 1');
  await page.getByTestId('tpr-test').first().locator('summary').click();
  await expect(page.getByTestId('tpr-tests')).toContainText('Anna');
  await page.getByTestId('tpr-tab-students').click();
  // a right teacher code unlocks group and projector mode on this device
  await expect(page.getByTestId('use-group')).toBeVisible();
  await expect(page.getByTestId('group-results')).toBeVisible();
  await page.reload();
  await expect(page.getByTestId('use-group')).toBeVisible();
});
