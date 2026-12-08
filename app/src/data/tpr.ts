import { dayKey } from '../features/progress/stats';
import type { Attempt } from './types';

/**
 * TPR: the student may share aggregates (topic, %, day) with the teacher of a group.
 * Nothing else leaves the device: no answers, no texts, no name (docs/spec/teacher-progress.md).
 */
export const PROGRESS_URL: string =
  import.meta.env.VITE_PROGRESS_URL || 'https://flinki-progress.flinki.workers.dev';

export const TPR_KEY = 'startklar_tpr_v1';
export const TEACHER_KEY = 'startklar_teacher_v1';

export interface TprState {
  groupCode: string;
  /** the nick as the teacher sees it, fixed at joining (a new nick = join again) */
  nick: string;
  /** random 32 bytes, hex; the server keeps only its hash (TPR-02) */
  secret: string;
  joinedAt: string;
  lastPush: string;
}

const NICK = /^[\p{L}\p{N} _.-]{1,20}$/u;
/** Same rule as the server: plain letters and digits, so a nick can never be markup. */
export const cleanNick = (v: string): string | null => {
  const s = v.normalize('NFC').trim().replace(/ {2,}/g, ' ');
  return NICK.test(s) ? s : null;
};

export interface TopicAgg {
  topicId: string;
  attempts: number;
  best: number;
  last: number;
  lastAt: string;
}

const TOPIC_ID = /^[A-Za-z0-9._:-]{1,64}$/;
const MAX_TOPICS = 200;

/**
 * TPR-03.2: per set, answers are grouped by local day. `attempts` = answers given,
 * `best`/`last` = accuracy of the best / the latest day (0..100), `lastAt` = latest day.
 */
export function aggregate(log: Attempt[]): TopicAgg[] {
  const bySet = new Map<string, Map<string, { n: number; ok: number }>>();
  for (const a of log) {
    if (!TOPIC_ID.test(a.setId)) continue;
    const days = bySet.get(a.setId) ?? new Map();
    const k = dayKey(new Date(a.createdAt));
    const d = days.get(k) ?? { n: 0, ok: 0 };
    d.n++;
    if (a.correct) d.ok++;
    days.set(k, d);
    bySet.set(a.setId, days);
  }
  const out: TopicAgg[] = [];
  for (const [topicId, days] of bySet) {
    const keys = [...days.keys()].sort();
    const pct = (k: string) => {
      const d = days.get(k) as { n: number; ok: number };
      return Math.round((100 * d.ok) / d.n);
    };
    out.push({
      topicId,
      attempts: [...days.values()].reduce((s, d) => s + d.n, 0),
      best: Math.max(...keys.map(pct)),
      last: pct(keys[keys.length - 1] as string),
      lastAt: keys[keys.length - 1] as string,
    });
  }
  return out.sort((a, b) => b.lastAt.localeCompare(a.lastAt)).slice(0, MAX_TOPICS);
}

export function loadTpr(storage: Storage = localStorage): TprState | null {
  try {
    const x = JSON.parse(storage.getItem(TPR_KEY) ?? 'null') as Partial<TprState> | null;
    if (!x || typeof x.groupCode !== 'string' || typeof x.nick !== 'string') return null;
    if (typeof x.secret !== 'string') return null;
    return { joinedAt: '', lastPush: '', ...x } as TprState;
  } catch {
    return null;
  }
}

export function saveTpr(s: TprState | null, storage: Storage = localStorage) {
  try {
    if (s) storage.setItem(TPR_KEY, JSON.stringify(s));
    else storage.removeItem(TPR_KEY);
  } catch {
    // storage unavailable: sharing works for this visit only
  }
}

export const newSecret = (): string =>
  [...crypto.getRandomValues(new Uint8Array(32))]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

export class TprError extends Error {
  constructor(public code: string) {
    super(code);
  }
}

export async function call<T = { ok: true }>(
  path: string,
  body: unknown,
  fetcher: typeof fetch = fetch,
): Promise<T> {
  let res: Response;
  try {
    res = await fetcher(`${PROGRESS_URL}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new TprError('offline');
  }
  const data = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!res.ok) throw new TprError(data?.error ?? 'server');
  return data as T;
}

const cred = (s: TprState) => ({ groupCode: s.groupCode, nick: s.nick, secret: s.secret });

/** Joins a group (or comes back with the same secret) and stores the membership. */
export async function joinGroup(groupCode: string, nick: string): Promise<TprState> {
  const clean = cleanNick(nick);
  if (!clean) throw new TprError('bad-nick');
  const prev = loadTpr();
  // the same nick keeps its secret, also under a new group code (the teacher can change the code)
  const secret = prev && prev.nick === clean ? prev.secret : newSecret();
  const state: TprState = {
    groupCode: groupCode.trim().toUpperCase(),
    nick: clean,
    secret,
    joinedAt: new Date().toISOString(),
    lastPush: '',
  };
  await call('/join', cred(state));
  saveTpr(state);
  return state;
}

/** `denied` for a student = the server no longer knows this membership (removed by the teacher, expired, group gone). */
const gone = (e: unknown) => e instanceof TprError && e.code === 'denied';

export async function pushProgress(log: Attempt[]): Promise<void> {
  const s = loadTpr();
  if (!s) return;
  try {
    await call('/push', { ...cred(s), topics: aggregate(log) });
  } catch (e) {
    // stop sending for a membership that is gone, instead of retrying it forever (SEC-07 audit)
    if (gone(e)) saveTpr(null);
    throw e;
  }
  saveTpr({ ...s, lastPush: new Date().toISOString() });
}

/** TPR-04.1: removes the student's rows on the server, then forgets the membership here. */
export async function leaveGroup(): Promise<void> {
  const s = loadTpr();
  if (!s) return;
  try {
    await call('/me/delete', cred(s));
  } catch (e) {
    if (!gone(e)) throw e; // already gone on the server: nothing left to delete
  }
  saveTpr(null);
}

/** Best effort, used before "delete all my data" (SEC-08): no network must not block the wipe. */
export async function leaveQuietly(): Promise<boolean> {
  try {
    await leaveGroup();
    return true;
  } catch {
    return !loadTpr();
  }
}

export interface TeacherCreds {
  groupCode: string;
  teacherCode: string;
}
export interface TeacherView {
  group: { code: string; created: string; active: string };
  members: { nick: string; joined: string; active: string; topics: TopicAgg[] }[];
}

export function loadTeacher(storage: Storage = localStorage): TeacherCreds | null {
  try {
    const x = JSON.parse(storage.getItem(TEACHER_KEY) ?? 'null') as TeacherCreds | null;
    return x && typeof x.groupCode === 'string' && typeof x.teacherCode === 'string' ? x : null;
  } catch {
    return null;
  }
}
export function saveTeacher(c: TeacherCreds | null, storage: Storage = localStorage) {
  try {
    if (c) storage.setItem(TEACHER_KEY, JSON.stringify(c));
    else storage.removeItem(TEACHER_KEY);
  } catch {
    // not remembered
  }
}
