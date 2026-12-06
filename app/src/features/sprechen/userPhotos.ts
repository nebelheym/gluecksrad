import { newId, nowIso } from '../../data/ids';
import { db as defaultDb, type StartklarDb, type UserPhoto } from '../questions/db';

export const MAX_BYTES = 20 * 1024 * 1024;
export const MAX_PHOTOS = 500;
const MAX_SIDE = 1600;

interface FileLike {
  name: string;
  type: string;
  size: number;
  webkitRelativePath?: string;
}

/** Topic of a picture: `root/topic/file` -> topic, `topic/file` -> topic, loose file -> fallback (like the old site). */
export function topicOf(f: FileLike, fallback: string): string {
  const parts = (f.webkitRelativePath || f.name).split('/');
  const raw = parts.length >= 3 ? parts[1] : parts.length === 2 ? parts[0] : fallback;
  return (raw ?? fallback).replace(/\s+/g, ' ').trim().slice(0, 80) || fallback;
}

export const acceptable = (f: FileLike): boolean =>
  f.type.startsWith('image/') && f.size <= MAX_BYTES;

/** Shrinks large photos so a class set fits comfortably on a phone. Falls back to the original. */
async function shrink(file: File): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
    if (k === 1) return file;
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k);
    c.height = Math.round(bmp.height * k);
    c.getContext('2d')?.drawImage(bmp, 0, 0, c.width, c.height);
    const out = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.88));
    return out ?? file;
  } catch {
    return file;
  }
}

/** Stores the pictures; returns how many were kept and in how many topics. */
export async function addUserPhotos(
  files: File[],
  fallbackTopic: string,
  db: StartklarDb = defaultDb,
): Promise<{ added: number; topics: number; skipped: number }> {
  const room = Math.max(0, MAX_PHOTOS - (await db.userPhotos.count()));
  const good = files.filter(acceptable).slice(0, room);
  const rows: UserPhoto[] = [];
  for (const f of good)
    rows.push({
      id: newId(),
      topic: topicOf(f, fallbackTopic),
      name: f.name.replace(/\.[^.]+$/, '').slice(0, 40),
      blob: await shrink(f),
      createdAt: nowIso(),
    });
  await db.userPhotos.bulkAdd(rows);
  return {
    added: rows.length,
    topics: new Set(rows.map((r) => r.topic)).size,
    skipped: files.length - rows.length,
  };
}

export async function loadUserPhotos(
  db: StartklarDb = defaultDb,
): Promise<Record<string, UserPhoto[]>> {
  const out: Record<string, UserPhoto[]> = {};
  for (const p of await db.userPhotos.orderBy('topic').toArray()) {
    const list = out[p.topic] ?? [];
    list.push(p);
    out[p.topic] = list;
  }
  return out;
}

export const clearUserPhotos = (db: StartklarDb = defaultDb) => db.userPhotos.clear();
