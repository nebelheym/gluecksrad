/**
 * Google sign-in in the browser (Google Identity Services, token model), SYNC-02.
 * Only an access token for `drive.appdata` (1 hour), kept in memory. No email, no profile, no server.
 */
export const SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const GIS_SRC = 'https://accounts.google.com/gsi/client';

/** OAuth client id of Flinki (not a secret, Google Cloud project of the owner). Empty = sync is not offered. */
export const CLIENT_ID: string =
  import.meta.env.VITE_GOOGLE_CLIENT_ID ??
  '780846233679-blod0r5qg3rqf9me5mldcs6bbh2sk6un.apps.googleusercontent.com';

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

let token = '';
let expires = 0;

export const currentToken = () => token;
/** valid for at least one more minute */
export const hasToken = () => !!token && Date.now() < expires - 60_000;
export const dropToken = () => {
  token = '';
  expires = 0;
};

/**
 * Asks Google for a token. With `consent` the account chooser and the consent screen are shown (first connect).
 * Without a tap Chrome usually blocks the Google window: then TokenError('blocked').
 */
export async function requestToken(consent = false): Promise<string> {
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
        resolve(token);
      },
      error_callback: (e) =>
        reject(new TokenError(e?.type === 'popup_failed_to_open' ? 'blocked' : 'denied')),
    });
    client.requestAccessToken({ prompt: consent ? 'consent' : '' });
  });
}

/** Withdraws Flinki's access to the Drive (disconnect). */
export async function revoke(): Promise<void> {
  const t = token;
  dropToken();
  if (!t || !window.google) return;
  await new Promise<void>((done) => window.google?.accounts.oauth2.revoke(t, done));
}
