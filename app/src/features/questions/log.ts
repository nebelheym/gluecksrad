import { newId, nowIso } from '../../data/ids';
import type { Attempt } from '../../data/types';
import { db as defaultDb, type StartklarDb } from './db';

/** Anything with an id, a version and questions: a QST set, a Lesen set, a Hören set. */
export interface SetLike {
  id: string;
  version: number;
  questions: { id: string }[];
}

export interface NewAttempt {
  setId: string;
  setVersion: number;
  questionId: string;
  /** Original (Blooket) position of the chosen answer, "1"–"4". */
  answer: string;
  correct: boolean;
  lessonId?: string;
  topicId?: string;
  exType?: string;
}

/** Append one attempt. The log is never edited. */
export async function recordAttempt(
  a: NewAttempt,
  deviceId: string,
  db: StartklarDb = defaultDb,
): Promise<Attempt> {
  const row: Attempt = { id: newId(), createdAt: nowIso(), deviceId, ...a };
  await db.attempts.add(row);
  return row;
}

export function attemptsFor(set: SetLike, db: StartklarDb = defaultDb): Promise<Attempt[]> {
  return db.attempts.where('[setId+setVersion]').equals([set.id, set.version]).sortBy('createdAt');
}

/** Latest attempt per question (by time, then insertion order). */
export function latestByQuestion(attempts: Attempt[]): Map<string, Attempt> {
  const m = new Map<string, Attempt>();
  for (const a of [...attempts].sort((x, y) => x.createdAt.localeCompare(y.createdAt)))
    m.set(a.questionId, a);
  return m;
}

/** Questions of this set version whose latest answer was wrong, in set order. */
export function wrongQuestionIds(set: SetLike, attempts: Attempt[]): string[] {
  const latest = latestByQuestion(
    attempts.filter((a) => a.setId === set.id && a.setVersion === set.version),
  );
  return set.questions.filter((q) => latest.get(q.id)?.correct === false).map((q) => q.id);
}

export interface SetSummary {
  total: number;
  answered: number;
  correct: number;
}

/** Progress by the latest answer to each question of this set version. */
export function summarize(set: SetLike, attempts: Attempt[]): SetSummary {
  const latest = latestByQuestion(
    attempts.filter((a) => a.setId === set.id && a.setVersion === set.version),
  );
  let answered = 0;
  let correct = 0;
  for (const q of set.questions) {
    const a = latest.get(q.id);
    if (!a) continue;
    answered++;
    if (a.correct) correct++;
  }
  return { total: set.questions.length, answered, correct };
}

export const EXPORT_FORMAT = 'startklar-attempts';

export async function exportLog(db: StartklarDb = defaultDb): Promise<string> {
  const attempts = await db.attempts.orderBy('createdAt').toArray();
  return JSON.stringify({ format: EXPORT_FORMAT, v: 1, exportedAt: nowIso(), attempts }, null, 2);
}

const isAttempt = (a: unknown): a is Attempt => {
  const x = a as Partial<Attempt> | null;
  return (
    !!x &&
    typeof x.id === 'string' &&
    typeof x.createdAt === 'string' &&
    typeof x.deviceId === 'string' &&
    typeof x.setId === 'string' &&
    Number.isInteger(x.setVersion) &&
    typeof x.questionId === 'string' &&
    typeof x.answer === 'string' &&
    typeof x.correct === 'boolean'
  );
};

/** Adds attempts from an export file; ids already present are skipped (no duplicates). Returns the number added. */
export async function importLog(text: string, db: StartklarDb = defaultDb): Promise<number> {
  let data: { format?: string; attempts?: unknown };
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('invalid');
  }
  if (data?.format !== EXPORT_FORMAT || !Array.isArray(data.attempts)) throw new Error('invalid');
  return mergeAttempts(data.attempts, db);
}

/** Adds the valid attempts whose ids are not in the log yet (file import and sync, SYNC-03). */
export async function mergeAttempts(list: unknown[], db: StartklarDb = defaultDb): Promise<number> {
  const rows = list.filter(isAttempt);
  const have = new Set(
    await db.attempts
      .bulkGet(rows.map((r) => r.id))
      .then((r) => r.filter(Boolean).map((x) => x?.id)),
  );
  const fresh = rows.filter((r) => !have.has(r.id));
  await db.attempts.bulkAdd(fresh);
  return fresh.length;
}

export const attemptCount = (db: StartklarDb = defaultDb) => db.attempts.count();

/**
 * SEC-08: deletes the IndexedDB and every `startklar_*` key. `gluecksrad_*` (the old site) is never touched.
 */
export async function wipeAllData(
  db: StartklarDb = defaultDb,
  storage: Storage = localStorage,
): Promise<void> {
  db.close();
  await db.delete();
  const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i) ?? '');
  for (const k of keys) if (k.startsWith('startklar_')) storage.removeItem(k);
  // downloaded Hören audio goes with the data (LH-05 / SEC-08)
  if (typeof caches !== 'undefined') await caches.delete('startklar-audio-v1');
}
