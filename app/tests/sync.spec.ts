import { type BrowserContext, expect, test } from '@playwright/test';

// SYNC-01…05 with a fake Google: the sign-in script and the Drive API are served by the test,
// one in-memory Drive is shared by two browser contexts (two devices).
test.use({ serviceWorkers: 'block' });

const GIS_STUB = `
window.google = { accounts: { oauth2: {
  initTokenClient: (c) => ({ requestAccessToken: () => (window.__tokens = (window.__tokens || 0) + 1) &&
    setTimeout(() => c.callback({ access_token: 'fake-token', expires_in: 3600 }), 10) }),
  initCodeClient: (c) => ({ requestCode: () => (window.__codes = (window.__codes || 0) + 1) &&
    setTimeout(() => c.callback({ code: 'code-' + window.__codes }), 10) }),
  hasGrantedAllScopes: () => true,
  revoke: (t, done) => done && done(),
} } };`;

type File = { name: string; body: string };

/** The Worker flinki-sync (SYNC-06), built into the e2e app as VITE_SYNC_URL. */
const SYNC = 'https://sync.flinki.test';
function fakeWorker() {
  const calls: { path: string; body: Record<string, string> }[] = [];
  let refreshStatus = 200;
  const install = async (ctx: BrowserContext) => {
    await ctx.route(`${SYNC}/**`, async (r) => {
      const req = r.request();
      const headers = {
        'Access-Control-Allow-Origin': req.headers().origin ?? '*',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      };
      if (req.method() === 'OPTIONS') return r.fulfill({ status: 204, headers });
      const path = new URL(req.url()).pathname;
      const body = JSON.parse(req.postData() ?? '{}');
      calls.push({ path, body });
      if (path === '/exchange')
        return r.fulfill({
          headers,
          json: { access_token: 'fake-token', expires_in: 3600, grant: 'sealed-grant' },
        });
      if (path === '/refresh') {
        expect(body.grant).toBe('sealed-grant');
        if (refreshStatus !== 200)
          return r.fulfill({ status: refreshStatus, headers, json: { error: 'invalid_grant' } });
        return r.fulfill({ headers, json: { access_token: 'fake-token', expires_in: 3600 } });
      }
      return r.fulfill({ headers, json: { ok: true } });
    });
  };
  return {
    calls,
    install,
    count: (path: string) => calls.filter((c) => c.path === path).length,
    failRefresh: (status: number) => {
      refreshStatus = status;
    },
  };
}
const expireToken = (page: import('@playwright/test').Page) =>
  page.evaluate(() => {
    const k = 'startklar_sync_token';
    const s = JSON.parse(localStorage.getItem(k) ?? '{}');
    localStorage.setItem(k, JSON.stringify({ ...s, expires: Date.now() - 1000 }));
  });

function fakeDrive() {
  const files = new Map<string, File>();
  let n = 0;
  const meta = (id: string) => ({
    id,
    name: files.get(id)?.name,
    md5Checksum: String(files.get(id)?.body.length) + (files.get(id)?.body.slice(-20) ?? ''),
  });
  const parts = (body: string) => {
    const chunks = body.split(/--flinki[a-z0-9]+/).filter((x) => x.includes('\r\n\r\n'));
    const pick = (i: number) =>
      (chunks[i] ?? '').split('\r\n\r\n').slice(1).join('\r\n\r\n').trim();
    return { meta: JSON.parse(pick(0) || '{}') as { name?: string }, content: pick(1) };
  };
  const install = async (ctx: BrowserContext) => {
    await ctx.route('https://accounts.google.com/gsi/client', (r) =>
      r.fulfill({ contentType: 'text/javascript', body: GIS_STUB }),
    );
    await ctx.route('https://www.googleapis.com/**', async (r) => {
      const req = r.request();
      const url = new URL(req.url());
      expect(req.headers().authorization).toBe('Bearer fake-token');
      const id = url.pathname.split('/files/')[1];
      const m = req.method();
      if (m === 'GET' && !id) {
        expect(url.searchParams.get('spaces')).toBe('appDataFolder');
        return r.fulfill({ json: { files: [...files.keys()].map(meta) } });
      }
      if (m === 'GET' && id) return r.fulfill({ body: files.get(id)?.body ?? '' });
      if (m === 'DELETE' && id) {
        files.delete(id);
        return r.fulfill({ status: 204, body: '' });
      }
      const p = parts(req.postData() ?? '');
      if (m === 'POST') {
        const key = `f${++n}`;
        files.set(key, { name: p.meta.name ?? '?', body: p.content });
        return r.fulfill({ json: meta(key) });
      }
      if (m === 'PATCH' && id) {
        files.set(id, { name: files.get(id)?.name ?? '?', body: p.content });
        return r.fulfill({ json: meta(id) });
      }
      return r.fulfill({ status: 400, body: 'unexpected' });
    });
  };
  return { files, install };
}

const attemptsFile = (count: number) =>
  JSON.stringify({
    format: 'startklar-attempts',
    v: 1,
    exportedAt: new Date().toISOString(),
    attempts: Array.from({ length: count }, (_, i) => ({
      id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
      createdAt: new Date(Date.UTC(2026, 11, 1, 10, i)).toISOString(),
      deviceId: 'will-be-other',
      setId: 'x',
      setVersion: 1,
      questionId: `q${i}`,
      answer: 'a',
      correct: true,
    })),
  });

test('SYNC-01…05: answers from the phone appear on the laptop through Google Drive; disconnect and delete', async ({
  browser,
}) => {
  const drive = fakeDrive();
  const worker = fakeWorker();
  const phone = await browser.newContext();
  const laptop = await browser.newContext();
  for (const c of [phone, laptop]) {
    await c.addInitScript(() => localStorage.setItem('startklar_lang', 'de'));
    await drive.install(c);
    await worker.install(c);
  }

  // phone: 3 answers of its own (recorded through the app), connect
  const p = await phone.newPage();
  await p.goto('./#/uben');
  await p.getByTestId('set-card').getByRole('link').first().click();
  for (let i = 0; i < 3; i++) {
    await p.getByTestId('opt-0').click();
    await p.getByTestId('next').click();
  }
  await p.goto('./#/uben');
  await expect(p.getByTestId('attempt-count')).toHaveText('3 Antworten gespeichert');
  const panel = p.getByTestId('sync-panel');
  await expect(panel).toContainText('Google Drive');
  await expect(panel.getByRole('link', { name: 'Mehr zum Datenschutz' })).toHaveAttribute(
    'href',
    /privacy\.html$/,
  );
  await p.getByTestId('sync-connect').click();
  await expect(p.getByTestId('sync-status')).toContainText('Synchronisiert');
  expect(drive.files.size).toBe(1);
  // teacher classes with names never go to the Drive
  const body = [...drive.files.values()][0]?.body ?? '';
  expect(JSON.parse(body).attempts).toHaveLength(3);
  expect(body).not.toContain('Anna');

  // laptop: 2 answers from a file, connect -> 5
  const l = await laptop.newPage();
  await l.goto('./#/uben');
  await l.getByTestId('import-file').setInputFiles({
    name: 'a.json',
    mimeType: 'application/json',
    buffer: Buffer.from(attemptsFile(2)),
  });
  await expect(l.getByTestId('attempt-count')).toHaveText('2 Antworten gespeichert');
  await l.getByTestId('sync-connect').click();
  await expect(l.getByTestId('sync-status')).toContainText('Synchronisiert');
  await expect(l.getByTestId('attempt-count')).toHaveText('5 Antworten gespeichert');
  await expect(l.getByTestId('sync-added')).toContainText('3');
  await expect(l.getByTestId('sync-devices')).toContainText('2');

  // one sign-in: Google gave a code, the Worker keeps nothing, the device keeps the sealed grant
  expect(worker.count('/exchange')).toBe(2);
  expect(await l.evaluate(() => localStorage.getItem('startklar_sync_grant'))).toBe('sealed-grant');

  // reload within the hour: the saved token is used, neither Google nor the Worker is asked
  await l.reload();
  await expect(l.getByTestId('sync-status')).toContainText('Synchronisiert');
  expect(worker.count('/refresh')).toBe(0);

  // SYNC-06: the hour is over -> a new token from the Worker, no Google window, no tap
  await expireToken(l);
  await l.reload();
  await expect(l.getByTestId('sync-status')).toContainText('Synchronisiert');
  expect(worker.count('/refresh')).toBe(1);
  expect(await l.evaluate(() => (window as { __codes?: number }).__codes ?? 0)).toBe(0);

  // access withdrawn at Google: one tap signs in again
  worker.failRefresh(401);
  await expireToken(l);
  await l.reload();
  await expect(l.getByTestId('sync-status')).toContainText('Jetzt synchronisieren');
  worker.failRefresh(200);
  await l.getByTestId('sync-now').click();
  await expect(l.getByTestId('sync-status')).toContainText('Synchronisiert');
  expect(worker.count('/exchange')).toBe(3);

  // disconnect keeps the local data
  await l.getByTestId('sync-off').click();
  await expect(l.getByTestId('sync-connect')).toBeVisible();
  await expect(l.getByTestId('attempt-count')).toHaveText('5 Antworten gespeichert');
  expect(await l.evaluate(() => localStorage.getItem('startklar_sync_token'))).toBeNull();
  expect(await l.evaluate(() => localStorage.getItem('startklar_sync_grant'))).toBeNull();
  expect(worker.count('/revoke')).toBe(1);

  // delete the copy in the Drive from the phone
  await p.getByTestId('sync-delete').click();
  await p.getByRole('button', { name: 'Aus Drive löschen' }).click();
  await expect(p.getByTestId('sync-connect')).toBeVisible();
  expect(drive.files.size).toBe(0);
  await expect(p.getByTestId('attempt-count')).toHaveText('3 Antworten gespeichert');

  await phone.close();
  await laptop.close();
});

test('SYNC-02: the privacy page is published', async ({ page }) => {
  await page.goto('./privacy.html');
  await expect(page.getByRole('heading', { level: 1 }).first()).toContainText('Datenschutz');
  await expect(page.getByText('drive.appdata').first()).toBeVisible();
});
