import { afterEach, describe, expect, it, vi } from 'vitest';
import worker, { type Env, open, SCOPE, seal } from '../src/index';

const env: Env = {
  GOOGLE_CLIENT_ID: 'cid',
  GOOGLE_CLIENT_SECRET: 'test-secret',
  ALLOWED_ORIGINS: 'https://nebelheym.github.io,http://localhost:5173',
};
const ORIGIN = 'https://nebelheym.github.io';
const post = (path: string, body: unknown, origin = ORIGIN) =>
  worker.fetch(
    new Request(`https://flinki-sync.flinki.workers.dev${path}`, {
      method: 'POST',
      headers: { Origin: origin, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
    env,
  );

type Call = { url: string; form: URLSearchParams };
function google(answer: (c: Call) => { status?: number; body?: unknown }) {
  const calls: Call[] = [];
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    const c = { url, form: new URLSearchParams(String(init.body)) };
    calls.push(c);
    const a = answer(c);
    return new Response(a.body === undefined ? '' : JSON.stringify(a.body), {
      status: a.status ?? 200,
    });
  });
  return calls;
}
afterEach(() => vi.unstubAllGlobals());

describe('SYNC-06 flinki-sync worker', () => {
  it('SYNC-06: the grant is encrypted, opens only with the same secret and cannot be tampered with', async () => {
    const g = await seal('1//refresh', 'test-secret');
    expect(g).not.toContain('refresh');
    expect(await open(g, 'test-secret')).toBe('1//refresh');
    expect(await open(g, 'other-secret')).toBeNull();
    expect(await open(`${g.slice(0, -2)}AA`, 'test-secret')).toBeNull();
    expect(await open('x', 'test-secret')).toBeNull();
  });

  it('SYNC-06: exchange returns a token and a sealed grant; the secret goes only to Google', async () => {
    const calls = google(() => ({
      body: { access_token: 'at1', expires_in: 3599, refresh_token: '1//rt', scope: SCOPE },
    }));
    const r = await post('/exchange', { code: 'c0de' });
    expect(r.status).toBe(200);
    expect(r.headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN);
    const body = (await r.json()) as { access_token: string; grant: string };
    expect(body.access_token).toBe('at1');
    expect(JSON.stringify(body)).not.toContain('1//rt');
    expect(JSON.stringify(body)).not.toContain('test-secret');
    expect(await open(body.grant, 'test-secret')).toBe('1//rt');
    expect(calls[0]?.form.get('redirect_uri')).toBe('postmessage');
    expect(calls[0]?.form.get('client_secret')).toBe('test-secret');
  });

  it('SYNC-06: refresh gives a new token without any Google window', async () => {
    const grant = await seal('1//rt', 'test-secret');
    const calls = google(() => ({ body: { access_token: 'at2', expires_in: 3599 } }));
    const r = await post('/refresh', { grant });
    expect(await r.json()).toEqual({ access_token: 'at2', expires_in: 3599 });
    expect(calls[0]?.form.get('refresh_token')).toBe('1//rt');
    expect(calls[0]?.form.get('grant_type')).toBe('refresh_token');
  });

  it('SYNC-06: a revoked access at Google or a foreign grant -> 401 invalid_grant', async () => {
    google(() => ({ status: 400, body: { error: 'invalid_grant' } }));
    expect((await post('/refresh', { grant: await seal('1//rt', 'test-secret') })).status).toBe(
      401,
    );
    expect((await post('/refresh', { grant: await seal('1//rt', 'stolen') })).status).toBe(401);
  });

  it('SYNC-06: more rights than drive.appdata are refused and revoked; no refresh token -> 409', async () => {
    const calls = google((c) =>
      c.url.includes('revoke')
        ? {}
        : {
            body: {
              access_token: 'a',
              refresh_token: 'r',
              scope: `${SCOPE} https://www.googleapis.com/auth/drive`,
            },
          },
    );
    expect((await post('/exchange', { code: 'c' })).status).toBe(400);
    expect(calls[1]?.url).toContain('revoke');
    const again = google((c) =>
      c.url.includes('revoke') ? {} : { body: { access_token: 'a', scope: SCOPE } },
    );
    expect((await post('/exchange', { code: 'c' })).status).toBe(409);
    // the earlier grant is withdrawn, so the next sign-in shows the consent screen
    expect(again[1]?.url).toContain('revoke');
    expect(again[1]?.form.get('token')).toBe('a');
  });

  it('SYNC-06: revoke tells Google to forget the grant', async () => {
    const calls = google(() => ({}));
    const r = await post('/revoke', { grant: await seal('1//rt', 'test-secret') });
    expect(await r.json()).toEqual({ ok: true });
    expect(calls[0]?.form.get('token')).toBe('1//rt');
  });

  it('SYNC-06: other sites, other methods and big bodies are refused', async () => {
    google(() => ({}));
    expect((await post('/refresh', { grant: 'x' }, 'https://evil.example')).status).toBe(403);
    const get = await worker.fetch(
      new Request('https://w/refresh', { headers: { Origin: ORIGIN } }),
      env,
    );
    expect(get.status).toBe(405);
    expect((await post('/refresh', { grant: 'x'.repeat(5000) })).status).toBe(413);
    const pre = await worker.fetch(
      new Request('https://w/refresh', { method: 'OPTIONS', headers: { Origin: ORIGIN } }),
      env,
    );
    expect(pre.status).toBe(204);
  });
});
