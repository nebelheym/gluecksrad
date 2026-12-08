import { db as defaultDb, type StartklarDb } from '../../features/questions/db';
import { EXPORT_FORMAT, mergeAttempts } from '../../features/questions/log';
import { nowIso } from '../ids';
import { cleanProfile, PROFILE_FORMAT, type Profile } from '../profile';
import type { RemoteStore } from './remote';

/**
 * One sync round (SYNC-03). Every device writes only its own file `attempts-<deviceId>.json`
 * (the attempts created on this device) and reads the files of the other devices.
 * The log is append-only with UUIDs, so merging is a union by `id`: no conflicts by design.
 */
export const SYNC_KEY = 'startklar_sync';
const PREFIX = 'attempts-';

export interface SyncMemo {
  /** md5 of every file of another device already merged */
  seen: Record<string, string>;
  /** own attempts in the last uploaded file */
  ownCount: number;
  lastSync?: string;
  /** devices with answers on the Drive after the last round, this one included (SYNC-04.3) */
  devices?: number;
}

export const emptyMemo = (): SyncMemo => ({ seen: {}, ownCount: -1 });

export const ownName = (deviceId: string) => `${PREFIX}${deviceId}.json`;

export interface SyncResult {
  added: number;
  uploaded: boolean;
  memo: SyncMemo;
}

/** PRF-04: how a sync round reads and replaces the device's profile. */
export interface ProfileIO {
  get: () => Profile;
  set: (p: Profile) => void;
}

export const PROFILE_FILE = 'profile.json';

/** PRF-04: the newer `updatedAt` wins; an untouched default profile always takes the Drive copy. */
async function syncProfile(
  remote: RemoteStore,
  files: Awaited<ReturnType<RemoteStore['list']>>,
  io: ProfileIO,
) {
  const local = io.get();
  const file = files.find((f) => f.name === PROFILE_FILE);
  let theirs: Profile | null = null;
  if (file) {
    try {
      const data = JSON.parse(await remote.read(file.id)) as { format?: string };
      if (data?.format === PROFILE_FORMAT) theirs = cleanProfile(data);
    } catch (e) {
      if (!(e instanceof SyntaxError)) throw e;
    }
  }
  if (theirs && theirs.updatedAt > local.updatedAt) io.set(theirs);
  else if (local.updatedAt && (!theirs || local.updatedAt > theirs.updatedAt))
    await remote.write(
      PROFILE_FILE,
      JSON.stringify({ format: PROFILE_FORMAT, ...local }),
      file?.id,
    );
}

export async function syncOnce(
  remote: RemoteStore,
  deviceId: string,
  memo: SyncMemo,
  db: StartklarDb = defaultDb,
  profile?: ProfileIO,
): Promise<SyncResult> {
  const files = await remote.list();
  if (profile) await syncProfile(remote, files, profile);
  const mine = ownName(deviceId);
  const seen: Record<string, string> = {};
  let added = 0;

  for (const f of files) {
    if (f.name === mine || !f.name.startsWith(PREFIX)) continue;
    if (memo.seen[f.name] === f.md5 && f.md5) {
      seen[f.name] = f.md5;
      continue;
    }
    try {
      const data = JSON.parse(await remote.read(f.id)) as { format?: string; attempts?: unknown };
      if (data?.format === EXPORT_FORMAT && Array.isArray(data.attempts))
        added += await mergeAttempts(data.attempts, db);
      seen[f.name] = f.md5;
    } catch (e) {
      if (!(e instanceof SyntaxError)) throw e;
      // a broken file of another device: skip it, the other files still sync
    }
  }

  const own = await db.attempts
    .where('createdAt')
    .above('')
    .filter((a) => a.deviceId === deviceId);
  const rows = (await own.toArray()).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const ownFile = files.find((f) => f.name === mine);
  let uploaded = false;
  if (!ownFile || rows.length !== memo.ownCount) {
    const body = JSON.stringify({
      format: EXPORT_FORMAT,
      v: 1,
      exportedAt: nowIso(),
      attempts: rows,
    });
    await remote.write(mine, body, ownFile?.id);
    uploaded = true;
  }
  const others = files.filter((f) => f.name !== mine && f.name.startsWith(PREFIX)).length;
  const devices = others + (ownFile || uploaded ? 1 : 0);
  return {
    added,
    uploaded,
    memo: { seen, ownCount: rows.length, lastSync: nowIso(), devices },
  };
}

/** SYNC-05: deletes every file of Flinki from the person's Drive app folder. */
export async function removeAll(remote: RemoteStore): Promise<number> {
  const files = await remote.list();
  for (const f of files) await remote.remove(f.id);
  return files.length;
}
