import { create } from 'zustand';
import { db } from '../../features/questions/db';
import { type Profile, useProfile } from '../profile';
import { useStore } from '../store';
import {
  CLIENT_ID,
  currentToken,
  dropToken,
  hasGrant,
  hasToken,
  preloadGis,
  requestToken,
  revoke,
  TokenError,
} from './auth';
import { AuthError, driveStore } from './remote';
import { emptyMemo, removeAll, SYNC_KEY, type SyncMemo, syncOnce } from './sync';

/**
 * When sync runs (SYNC-04): after connecting, when the app opens or comes back, ~30 s after a new answer
 * (only while the token is valid, so the Google window never pops up during practice), and on the button.
 */
export type SyncStatus = 'off' | 'idle' | 'syncing' | 'needsTap' | 'error';

interface Saved extends SyncMemo {
  on: boolean;
}

interface SyncState {
  status: SyncStatus;
  lastSync?: string;
  /** answers that came from other devices in the last round */
  added: number;
  /** devices with answers on the Drive (SYNC-04.3) */
  devices?: number;
  error?: 'offline' | 'denied' | 'other';
}

export const useSync = create<SyncState>(() => ({ status: 'off', added: 0 }));

export const syncAvailable = () => !!CLIENT_ID;

function load(): Saved {
  try {
    const raw = localStorage.getItem(SYNC_KEY);
    if (raw) return { ...emptyMemo(), on: false, ...JSON.parse(raw) };
  } catch {
    // ignore: sync just looks disconnected
  }
  return { ...emptyMemo(), on: false };
}
function save(s: Saved) {
  try {
    localStorage.setItem(SYNC_KEY, JSON.stringify(s));
  } catch {
    // storage blocked
  }
}

const remote = driveStore(currentToken);
let running: Promise<void> | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;

/** A tap renews a token that has less than this left, so the sync in the background never runs out of it. */
const RENEW_BEFORE = 5 * 60_000;

async function ensureToken(interactive: boolean, consent = false) {
  if (hasToken(interactive ? RENEW_BEFORE : undefined)) return;
  await requestToken(consent && interactive);
}

const profileIO = {
  get: () => useProfile.getState().profile,
  set: (p: Profile) => useProfile.getState().replace(p),
};

/** One round; `interactive` = started by a tap, so the Google window may open. */
export function syncNow(interactive = false): Promise<void> {
  if (!syncAvailable() || !load().on) return Promise.resolve();
  running ??= (async () => {
    useSync.setState({ status: 'syncing', error: undefined });
    try {
      if (!navigator.onLine) throw new TokenError('offline');
      await ensureToken(interactive);
      const saved = load();
      let r: Awaited<ReturnType<typeof syncOnce>>;
      try {
        r = await syncOnce(remote, useStore.getState().deviceId, saved, undefined, profileIO);
      } catch (e) {
        if (!(e instanceof AuthError)) throw e;
        // token expired or revoked: one fresh try
        dropToken();
        await ensureToken(interactive);
        r = await syncOnce(remote, useStore.getState().deviceId, saved, undefined, profileIO);
      }
      save({ ...r.memo, on: load().on });
      dirty = false;
      useSync.setState({
        status: 'idle',
        lastSync: r.memo.lastSync,
        added: r.added,
        devices: r.memo.devices,
      });
      if (r.added) window.dispatchEvent(new Event('startklar-sync'));
    } catch (e) {
      if (e instanceof TokenError && e.kind === 'blocked') useSync.setState({ status: 'needsTap' });
      else if (e instanceof TokenError && (e.kind === 'denied' || e.kind === 'scope'))
        useSync.setState({ status: interactive ? 'error' : 'needsTap', error: 'denied' });
      else
        useSync.setState({
          status: 'error',
          error: e instanceof TokenError && e.kind === 'offline' ? 'offline' : 'other',
        });
    } finally {
      running = null;
    }
  })();
  return running;
}

/** First connect: account chooser + consent, then the first round. */
export async function connect(): Promise<void> {
  try {
    await requestToken(true);
  } catch (e) {
    useSync.setState({
      status: 'off',
      error: e instanceof TokenError && e.kind === 'offline' ? 'offline' : 'denied',
    });
    return;
  }
  save({ ...emptyMemo(), on: true });
  await syncNow(true);
}

/** SYNC-05: stop syncing; the data on this device stays. */
export async function disconnect(): Promise<void> {
  save({ ...emptyMemo(), on: false });
  await revoke();
  useSync.setState({
    status: 'off',
    lastSync: undefined,
    added: 0,
    devices: undefined,
    error: undefined,
  });
}

/** SYNC-05: delete Flinki's files from the Drive, then disconnect. Returns false when it failed. */
export async function deleteRemote(): Promise<boolean> {
  try {
    await ensureToken(true);
    await removeAll(remote);
  } catch {
    useSync.setState({ status: 'error', error: 'other' });
    return false;
  }
  await disconnect();
  return true;
}

/** A new answer is not on the Drive yet. */
let dirty = false;
/** Without a Google window: a valid token, or the Worker grant renews it silently (SYNC-06). */
const canSyncQuietly = () => hasToken() || hasGrant();

/** SYNC-04.1: a few seconds after a new answer, so a burst of answers goes up in one round. */
const AFTER_ANSWER = 5_000;
function schedule() {
  dirty = true;
  clearTimeout(timer);
  timer = setTimeout(() => {
    if (canSyncQuietly()) void syncNow();
  }, AFTER_ANSWER);
}

let started = false;
/** Called once at start-up. */
export function startSync() {
  if (started || !syncAvailable()) return;
  started = true;
  const saved = load();
  if (!saved.on) return;
  useSync.setState({ status: 'idle', lastSync: saved.lastSync, devices: saved.devices });
  void syncNow();
  document.addEventListener('visibilitychange', () => {
    if (!load().on) return;
    if (document.visibilityState === 'hidden') {
      // leaving the app: send the last answers now, not on the next visit
      if (dirty && canSyncQuietly()) {
        clearTimeout(timer);
        void syncNow();
      }
      return;
    }
    const last = useSync.getState().lastSync;
    if (!last || Date.now() - Date.parse(last) > 60_000) void syncNow();
  });
  window.addEventListener('online', () => void syncNow());

  // SYNC-04.2: Google gives a browser app no silent renewal; its window may open only on a tap.
  // So the first tap anywhere after (or shortly before) the hour runs out renews the token:
  // the Google window flashes and closes by itself, no sign-in button is needed.
  void preloadGis();
  let cooldown = 0;
  const renewOnTap = () => {
    if (running || !load().on || hasToken(RENEW_BEFORE) || !navigator.onLine) return;
    if (Date.now() < cooldown) return;
    cooldown = Date.now() + 60_000;
    void syncNow(true).then(() => {
      // closed or refused: do not open the window on every tap
      if (useSync.getState().status !== 'idle') cooldown = Date.now() + 10 * 60_000;
    });
  };
  document.addEventListener('pointerdown', renewOnTap, { capture: true });
  document.addEventListener('keydown', renewOnTap, { capture: true });
  db.attempts.hook('creating', () => {
    if (load().on) schedule();
  });
}
