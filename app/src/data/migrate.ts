import { db, type UserPhoto } from '../features/questions/db';
import type { Attempt } from './types';

/**
 * One-time move of local data from the old address (GitHub Pages) to the new one (Cloudflare Pages).
 * localStorage and IndexedDB belong to an origin, so nothing moves by itself. The person taps a button,
 * the old address opens in a pop-up (top level, so its storage is readable), and `bridge.html` there
 * posts the data back to the opener. Only the exact origins below are trusted, in both directions.
 */
export const MIGRATE_FROM = (import.meta.env.VITE_MIGRATE_FROM as string | undefined) ?? '';
const BRIDGE_PATH = '/gluecksrad/next/bridge.html';
/** Not a `startklar_` key: "delete all my data" must not bring the offer back. */
export const MIGRATED_KEY = 'flinki_migrated';
const KEY_PREFIX = /^(startklar_|gluecksrad_)/;
// Short-lived or per-session values that make no sense on another origin.
const SKIP_KEYS = new Set([
  'startklar_sync_token',
  'startklar_sync_grant',
  'startklar_sw_auto_applied',
]);

export interface BridgePayload {
  type: 'flinki-bridge';
  v: 1;
  ls: Record<string, string>;
  attempts: Attempt[];
  photos: UserPhoto[];
}

export function migrationPending(storage: Pick<Storage, 'getItem'> = localStorage): boolean {
  if (!MIGRATE_FROM || location.origin === MIGRATE_FROM) return false;
  try {
    return storage.getItem(MIGRATED_KEY) === null;
  } catch {
    return false;
  }
}

export function markMigrated(storage: Pick<Storage, 'setItem'> = localStorage) {
  try {
    storage.setItem(MIGRATED_KEY, '1');
  } catch {
    // blocked storage: the offer simply stays
  }
}

export function isBridgePayload(d: unknown): d is BridgePayload {
  const p = d as Partial<BridgePayload> | null;
  return (
    !!p &&
    p.type === 'flinki-bridge' &&
    p.v === 1 &&
    typeof p.ls === 'object' &&
    p.ls !== null &&
    Array.isArray(p.attempts) &&
    Array.isArray(p.photos)
  );
}

/** Writes the received data. The old address stays untouched, so this can be repeated. Returns what arrived. */
export async function applyPayload(
  p: BridgePayload,
  storage: Pick<Storage, 'setItem'> = localStorage,
): Promise<{ keys: number; attempts: number }> {
  let keys = 0;
  for (const [k, v] of Object.entries(p.ls)) {
    if (typeof v !== 'string' || !KEY_PREFIX.test(k) || SKIP_KEYS.has(k)) continue;
    storage.setItem(k, v);
    keys++;
  }
  const attempts = p.attempts.filter((a) => a && typeof a.id === 'string');
  if (attempts.length) await db.attempts.bulkPut(attempts);
  const photos = p.photos.filter((x) => x && typeof x.id === 'string' && x.blob instanceof Blob);
  if (photos.length) await db.userPhotos.bulkPut(photos);
  return { keys, attempts: attempts.length };
}

export type MigrateResult = 'done' | 'empty' | 'blocked' | 'timeout' | 'error';

/** Must be called from a tap (pop-up blockers). Resolves when the data is written or something failed. */
export function runMigration(): Promise<MigrateResult> {
  return new Promise((resolve) => {
    const win = window.open(
      `${MIGRATE_FROM}${BRIDGE_PATH}?o=${encodeURIComponent(location.origin)}`,
      '_blank',
    );
    if (!win) return resolve('blocked');
    let finished = false;
    const finish = (r: MigrateResult) => {
      if (finished) return;
      finished = true;
      window.removeEventListener('message', onMessage);
      clearTimeout(timer);
      resolve(r);
    };
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== MIGRATE_FROM || e.source !== win) return;
      if (!isBridgePayload(e.data)) return;
      const p = e.data;
      applyPayload(p)
        .then(({ keys, attempts }) => {
          win.postMessage({ type: 'flinki-bridge-ack' }, MIGRATE_FROM);
          finish(keys + attempts === 0 ? 'empty' : 'done');
        })
        .catch(() => finish('error'));
    };
    window.addEventListener('message', onMessage);
    const timer = setTimeout(() => finish('timeout'), 60_000);
  });
}
