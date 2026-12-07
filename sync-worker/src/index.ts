/**
 * flinki-sync — keeps the Google Drive sign-in of Flinki alive (docs/spec/sync.md SYNC-06).
 *
 * Stateless: no database, no KV, no logs of tokens. The Google refresh token is encrypted here
 * (AES-GCM, key derived from the client secret) and handed back to the device as an opaque `grant`.
 * The device cannot use it without this Worker; this Worker cannot use it without the device.
 *
 *   POST /exchange {code}   -> {access_token, expires_in, grant}   first sign-in (GIS code client, popup)
 *   POST /refresh  {grant}  -> {access_token, expires_in}          new 1-hour token, no Google window
 *   POST /revoke   {grant}  -> {ok: true}                          disconnect: Google forgets the grant
 */
export interface Env {
  GOOGLE_CLIENT_ID: string;
  GOOGLE_CLIENT_SECRET: string;
  /** comma-separated origins allowed to call (the Pages site, the dev server) */
  ALLOWED_ORIGINS: string;
}

export const SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const REVOKE_URL = 'https://oauth2.googleapis.com/revoke';
const MAX_BODY = 4096;
const AAD = new TextEncoder().encode('flinki-sync-grant-v1');

const b64url = (b: Uint8Array) =>
  btoa(String.fromCharCode(...b))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
const unb64url = (s: string) =>
  Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

async function grantKey(secret: string): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    'HKDF',
    false,
    ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    {
      name: 'HKDF',
      hash: 'SHA-256',
      salt: new TextEncoder().encode('flinki'),
      info: new TextEncoder().encode('sync-grant-v1'),
    },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function seal(refreshToken: string, secret: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv, additionalData: AAD },
      await grantKey(secret),
      new TextEncoder().encode(refreshToken),
    ),
  );
  const out = new Uint8Array(iv.length + ct.length);
  out.set(iv);
  out.set(ct, iv.length);
  return b64url(out);
}

/** null when the grant is not one of ours (tampered, other key) */
export async function open(grant: string, secret: string): Promise<string | null> {
  try {
    const raw = unb64url(grant);
    if (raw.length < 13 + 16) return null;
    const pt = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: raw.slice(0, 12), additionalData: AAD },
      await grantKey(secret),
      raw.slice(12),
    );
    return new TextDecoder().decode(pt);
  } catch {
    return null;
  }
}

function cors(origin: string) {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

interface GoogleToken {
  access_token?: string;
  expires_in?: number;
  refresh_token?: string;
  scope?: string;
  error?: string;
}

async function google(
  url: string,
  form: Record<string, string>,
): Promise<{ status: number; body: GoogleToken }> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(form),
  });
  let body: GoogleToken = {};
  try {
    body = (await res.json()) as GoogleToken;
  } catch {
    // revoke answers with an empty body
  }
  return { status: res.status, body };
}

/** Only drive.appdata may be granted: a token with more rights is refused and revoked. */
const onlyAppData = (scope: string | undefined) =>
  !!scope && scope.split(' ').every((s) => s === SCOPE);

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const origin = req.headers.get('Origin') ?? '';
    const allowed = env.ALLOWED_ORIGINS.split(',').map((s) => s.trim());
    if (!allowed.includes(origin)) return new Response('forbidden', { status: 403 });
    const h = cors(origin);
    const json = (data: unknown, status = 200) =>
      new Response(JSON.stringify(data), {
        status,
        headers: { ...h, 'Content-Type': 'application/json' },
      });

    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
    if (req.method !== 'POST') return json({ error: 'method' }, 405);
    const path = new URL(req.url).pathname;

    const text = await req.text();
    if (text.length > MAX_BODY) return json({ error: 'too_large' }, 413);
    let body: { code?: unknown; grant?: unknown };
    try {
      body = JSON.parse(text);
    } catch {
      return json({ error: 'bad_request' }, 400);
    }

    const creds = { client_id: env.GOOGLE_CLIENT_ID, client_secret: env.GOOGLE_CLIENT_SECRET };

    if (path === '/exchange') {
      if (typeof body.code !== 'string' || !body.code) return json({ error: 'bad_request' }, 400);
      const r = await google(TOKEN_URL, {
        ...creds,
        code: body.code,
        grant_type: 'authorization_code',
        redirect_uri: 'postmessage',
      });
      if (r.status !== 200 || !r.body.access_token) return json({ error: 'exchange_failed' }, 400);
      if (!onlyAppData(r.body.scope)) {
        await google(REVOKE_URL, { token: r.body.refresh_token ?? r.body.access_token });
        return json({ error: 'scope' }, 400);
      }
      // Google gives a refresh token only on the first consent. When it was granted earlier (e.g. with the
      // token model), withdraw that grant: the next sign-in shows the consent screen and brings the token.
      if (!r.body.refresh_token) {
        await google(REVOKE_URL, { token: r.body.access_token });
        return json({ error: 'no_refresh_token' }, 409);
      }
      return json({
        access_token: r.body.access_token,
        expires_in: r.body.expires_in ?? 3600,
        grant: await seal(r.body.refresh_token, env.GOOGLE_CLIENT_SECRET),
      });
    }

    if (path === '/refresh' || path === '/revoke') {
      if (typeof body.grant !== 'string') return json({ error: 'bad_request' }, 400);
      const refresh = await open(body.grant, env.GOOGLE_CLIENT_SECRET);
      if (!refresh) return json({ error: 'invalid_grant' }, 401);
      if (path === '/revoke') {
        await google(REVOKE_URL, { token: refresh });
        return json({ ok: true });
      }
      const r = await google(TOKEN_URL, {
        ...creds,
        refresh_token: refresh,
        grant_type: 'refresh_token',
      });
      if (r.body.error === 'invalid_grant') return json({ error: 'invalid_grant' }, 401);
      if (r.status !== 200 || !r.body.access_token) return json({ error: 'refresh_failed' }, 502);
      return json({ access_token: r.body.access_token, expires_in: r.body.expires_in ?? 3600 });
    }

    return json({ error: 'not_found' }, 404);
  },
};
