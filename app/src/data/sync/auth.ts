/**
 * Google sign-in in the browser (Google Identity Services), SYNC-02 and SYNC-06.
 * With the Worker `flinki-sync` (VITE_SYNC_URL): one sign-in, then new 1-hour tokens come from the Worker
 * without any Google window; the device keeps only an encrypted `grant` that is useless without the Worker.
 * Without it: token model, a short Google window once an hour. Always only `drive.appdata`, no email, no profile.
 */
export const SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const GIS_SRC = 'https://accounts.google.com/gsi/client';

/** OAuth client id of Flinki (not a secret, Google Cloud project of the owner). Empty = sync is not offered. */
export const CLIENT_ID: string =
  import.meta.env.VITE_GOOGLE_CLIENT_ID ??
  '780846233679-blod0r5qg3rqf9me5mldcs6bbh2sk6un.apps.googleusercontent.com';

/** Worker flinki-sync (not a secret; checked live 07.12.2026). VITE_SYNC_URL overrides it (e2e uses a fake). */
export const SYNC_URL: string =
  import.meta.env.VITE_SYNC_URL || 'https://flinki-sync.flinki.workers.dev';
export const GRANT_KEY = 'startklar_sync_grant';

interface TokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
}
interface TokenClient {
  requestAccessToken(o?: { prompt?: string }): void;
}
interface Gis {
  accounts: {
    oauth2: {
      initTokenClient(c: {
        client_id: string;
        scope: string;
        callback: (r: TokenResponse) => void;
        error_callback?: (e: { type?: string }) => void;
      }): TokenClient;
      initCodeClient(c: {
        client_id: string;
        scope: string;
        ux_mode: 'popup';
        callback: (r: { code?: string; scope?: string; error?: string }) => void;
        error_callback?: (e: { type?: string }) => void;
      }): { requestCode(): void };
      hasGrantedAllScopes(r: TokenResponse, scope: string): boolean;
      revoke(token: string, done?: () => void): void;
    };
  };
}
declare global {
  interface Window {
    google?: Gis;
  }
}

/** Why a token could not be obtained. `blocked` = the Google window could not open without a tap. */
export class TokenError extends Error {
  constructor(public kind: 'blocked' | 'denied' | 'scope' | 'offline' | 'other') {
    super(kind);
  }
}

let gisLoad: Promise<Gis> | null = null;
function loadGis(): Promise<Gis> {
  if (window.google?.accounts?.oauth2) return Promise.resolve(window.google);
  gisLoad ??= new Promise<Gis>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = GIS_SRC;
    s.async = true;
    s.onload = () => (window.google ? resolve(window.google) : reject(new TokenError('other')));
    s.onerror = () => {
      gisLoad = null;
      reject(new TokenError('offline'));
    };
    document.head.appendChild(s);
  });
  return gisLoad;
}

/**
 * The access token (1 hour, `drive.appdata` only) is kept until it expires, so reloading or reopening
 * the app within the hour needs no new Google window (SYNC-02.3). Removed on disconnect and by
 * "delete all my data" (`startklar_*`).
 */
export const TOKEN_KEY = 'startklar_sync_token';

function loadSaved(): { token: string; expires: number } {
  try {
    const s = JSON.parse(localStorage.getItem(TOKEN_KEY) ?? 'null') as {
      token?: unknown;
      expires?: unknown;
    } | null;
    if (s && typeof s.token === 'string' && typeof s.expires === 'number' && s.expires > Date.now())
      return { token: s.token, expires: s.expires };
  } catch {
    // storage blocked or broken: sign in again
  }
  return { token: '', expires: 0 };
}

let { token, expires } = loadSaved();

function persist() {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, JSON.stringify({ token, expires }));
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // storage blocked: the token lives only in memory
  }
}

export const currentToken = () => token;
/** valid for at least `marginMs` more (default one minute) */
export const hasToken = (marginMs = 60_000) => !!token && Date.now() < expires - marginMs;
export const dropToken = () => {
  token = '';
  expires = 0;
  persist();
};

/**
 * Asks Google for a token. With `consent` the account chooser and the consent screen are shown (first connect).
 * Without a tap Chrome usually blocks the Google window: then TokenError('blocked').
 */
export async function requestToken(consent = false): Promise<string> {
  if (SYNC_URL) return getGrant() ? refreshWithGrant() : signInWithGrant();
  const gis = await loadGis();
  return new Promise<string>((resolve, reject) => {
    const client = gis.accounts.oauth2.initTokenClient({
      client_id: CLIENT_ID,
      scope: SCOPE,
      callback: (r) => {
        if (r.error || !r.access_token) return reject(new TokenError('denied'));
        if (!gis.accounts.oauth2.hasGrantedAllScopes(r, SCOPE))
          return reject(new TokenError('scope'));
        token = r.access_token;
        expires = Date.now() + (r.expires_in ?? 3600) * 1000;
        persist();
        resolve(token);
      },
      error_callback: (e) =>
        reject(new TokenError(e?.type === 'popup_failed_to_open' ? 'blocked' : 'denied')),
    });
    client.requestAccessToken({ prompt: consent ? 'consent' : '' });
  });
}

const getGrant = () => {
  try {
    return localStorage.getItem(GRANT_KEY) ?? '';
  } catch {
    return '';
  }
};
const setGrant = (g: string) => {
  try {
    if (g) localStorage.setItem(GRANT_KEY, g);
    else localStorage.removeItem(GRANT_KEY);
  } catch {
    // storage blocked: the sign-in lasts only this hour
  }
};
export const hasGrant = () => !!getGrant();

function setToken(t: string, expiresIn: number | undefined) {
  token = t;
  expires = Date.now() + (expiresIn ?? 3600) * 1000;
  persist();
  return token;
}

class NeedsConsent extends Error {}

async function callWorker(path: string, body: object): Promise<Record<string, unknown>> {
  let res: Response;
  try {
    res = await fetch(`${SYNC_URL}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new TokenError('offline');
  }
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (res.status === 401) {
    // the access was withdrawn at Google (or the grant is not ours): sign in again
    setGrant('');
    throw new TokenError('denied');
  }
  if (res.status === 409) throw new NeedsConsent();
  if (!res.ok)
    throw new TokenError(res.status === 400 && data.error === 'scope' ? 'scope' : 'other');
  return data;
}

/** SYNC-06: a new 1-hour token from the Worker, no Google window, no tap. */
async function refreshWithGrant(): Promise<string> {
  const r = await callWorker('/refresh', { grant: getGrant() });
  if (typeof r.access_token !== 'string') throw new TokenError('other');
  return setToken(r.access_token, r.expires_in as number | undefined);
}

/** SYNC-06: the one sign-in: Google window with consent, the code goes to the Worker, the grant stays here. */
async function signInWithGrant(retry = true): Promise<string> {
  const gis = await loadGis();
  const code = await new Promise<string>((resolve, reject) => {
    gis.accounts.oauth2
      .initCodeClient({
        client_id: CLIENT_ID,
        scope: SCOPE,
        ux_mode: 'popup',
        callback: (r) => (r.code && !r.error ? resolve(r.code) : reject(new TokenError('denied'))),
        error_callback: (e) =>
          reject(new TokenError(e?.type === 'popup_failed_to_open' ? 'blocked' : 'denied')),
      })
      .requestCode();
  });
  let r: Record<string, unknown>;
  try {
    r = await callWorker('/exchange', { code });
  } catch (e) {
    // access granted earlier without a refresh token: the Worker withdrew it, ask once more with consent
    if (e instanceof NeedsConsent && retry) return signInWithGrant(false);
    throw e instanceof NeedsConsent ? new TokenError('other') : e;
  }
  if (typeof r.access_token !== 'string' || typeof r.grant !== 'string')
    throw new TokenError('other');
  setGrant(r.grant);
  return setToken(r.access_token, r.expires_in as number | undefined);
}

/** Withdraws Flinki's access to the Drive (disconnect). */
export async function revoke(): Promise<void> {
  const grant = getGrant();
  setGrant('');
  if (SYNC_URL && grant) {
    dropToken();
    await callWorker('/revoke', { grant }).catch(() => undefined);
    return;
  }
  const t = token;
  dropToken();
  if (!t || !window.google) return;
  await new Promise<void>((done) => window.google?.accounts.oauth2.revoke(t, done));
}

/** Loads the Google script ahead, so a renewal started by a tap opens its window while the tap still counts. */
export const preloadGis = () =>
  loadGis().then(
    () => undefined,
    () => undefined,
  );
