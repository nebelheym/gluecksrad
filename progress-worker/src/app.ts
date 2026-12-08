import { ensureSchema } from './db';
import type { Env } from './env';
import {
  addDays,
  berlinDay,
  num,
  randomCode,
  safeEqual,
  sha256Hex,
} from './util';
import {
  GROUP_CODE,
  SECRET,
  TEACHER_CODE,
  cleanNick,
  cleanTopics,
  nickKey,
} from './validate';

export class Fail extends Error {
  constructor(
    public code: string,
    public status: number,
  ) {
    super(code);
  }
}

const MAX_FAILS_PER_HOUR = 20;

/** Same answer for "no such group" and "wrong code" (TPR-06.4). */
const denied = () => new Fail('denied', 403);

function hourKey(now: Date): string {
  return now.toISOString().slice(0, 13);
}

async function checkLocked(env: Env, group: string, now: Date) {
  const row = await env.DB.prepare('SELECT n FROM fails WHERE group_code = ? AND hour = ?')
    .bind(group, hourKey(now))
    .first<{ n: number }>();
  if (row && row.n >= MAX_FAILS_PER_HOUR) throw new Fail('locked', 429);
}

async function recordFail(env: Env, group: string, now: Date) {
  await env.DB.prepare(
    `INSERT INTO fails (group_code, hour, n) VALUES (?, ?, 1)
     ON CONFLICT (group_code, hour) DO UPDATE SET n = n + 1`,
  )
    .bind(group, hourKey(now))
    .run();
}

function str(body: Record<string, unknown>, k: string): string {
  const v = body[k];
  if (typeof v !== 'string') throw new Fail('bad-request', 400);
  return v;
}

function groupCodeOf(body: Record<string, unknown>): string {
  const g = str(body, 'groupCode').trim().toUpperCase();
  if (!GROUP_CODE.test(g)) throw new Fail('bad-request', 400);
  return g;
}

async function requireTeacher(env: Env, body: Record<string, unknown>, now: Date): Promise<string> {
  const group = groupCodeOf(body);
  const code = str(body, 'teacherCode').trim().toUpperCase();
  if (!TEACHER_CODE.test(code)) throw denied();
  await checkLocked(env, group, now);
  const row = await env.DB.prepare('SELECT teacher_hash FROM groups WHERE code = ?')
    .bind(group)
    .first<{ teacher_hash: string }>();
  const hash = await sha256Hex(`teacher:${code}`);
  // compare also when the group does not exist, so the timing does not tell
  if (!row || !safeEqual(row.teacher_hash, hash)) {
    if (row) await recordFail(env, group, now);
    throw denied();
  }
  return group;
}

async function requireStudent(
  env: Env,
  body: Record<string, unknown>,
  now: Date,
): Promise<{ group: string; key: string }> {
  const group = groupCodeOf(body);
  const nick = cleanNick(body.nick);
  const secret = str(body, 'secret');
  if (!nick || !SECRET.test(secret)) throw denied();
  // No per-group lock here: the secret has 256 bits, so it cannot be guessed, and counting
  // a stale secret (a removed student's device keeps pushing) would lock the whole group,
  // teacher included, for an hour (SEC-07 audit 07.12.2026).
  const key = nickKey(nick);
  const row = await env.DB.prepare(
    'SELECT secret_hash FROM members WHERE group_code = ? AND nick_key = ?',
  )
    .bind(group, key)
    .first<{ secret_hash: string }>();
  const hash = await sha256Hex(`device:${secret}`);
  if (!row || !safeEqual(row.secret_hash, hash)) throw denied();
  return { group, key };
}

const touchGroup = (env: Env, group: string, day: string) =>
  env.DB.prepare('UPDATE groups SET active = ? WHERE code = ?').bind(day, group);

export type Handler = (env: Env, body: Record<string, unknown>, now: Date) => Promise<unknown>;

export const handlers: Record<string, Handler> = {
  /** Only the owner (who knows GROUP_CREATE_CODE) can create groups (TPR-06.3). */
  async '/group/create'(env, body, now) {
    const given = str(body, 'creatorCode');
    const want = env.GROUP_CREATE_CODE;
    if (!want || !safeEqual(await sha256Hex(given), await sha256Hex(want))) throw denied();
    const count = await env.DB.prepare('SELECT COUNT(*) AS n FROM groups').first<{ n: number }>();
    if ((count?.n ?? 0) >= num(env.MAX_GROUPS, 20)) throw new Fail('limit-groups', 429);
    const day = berlinDay(now);
    const groupCode = randomCode(6);
    const teacherCode = randomCode(20);
    await env.DB.prepare('INSERT INTO groups (code, teacher_hash, created, active) VALUES (?, ?, ?, ?)')
      .bind(groupCode, await sha256Hex(`teacher:${teacherCode}`), day, day)
      .run();
    return { groupCode, teacherCode };
  },

  /** Join, or come back with the same secret. Anyone with the group code may join (TPR-01). */
  async '/join'(env, body, now) {
    const group = groupCodeOf(body);
    const nick = cleanNick(body.nick);
    const secret = str(body, 'secret');
    if (!nick || !SECRET.test(secret)) throw new Fail('bad-request', 400);
    // The per-group lock guards the teacher code only; guessing group codes is limited per IP.
    const exists = await env.DB.prepare('SELECT 1 AS x FROM groups WHERE code = ?')
      .bind(group)
      .first();
    if (!exists) throw denied();
    const key = nickKey(nick);
    const hash = await sha256Hex(`device:${secret}`);
    const day = berlinDay(now);
    const row = await env.DB.prepare(
      'SELECT secret_hash FROM members WHERE group_code = ? AND nick_key = ?',
    )
      .bind(group, key)
      .first<{ secret_hash: string }>();
    if (row) {
      if (!safeEqual(row.secret_hash, hash)) throw new Fail('nick-taken', 409);
    } else {
      const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM members WHERE group_code = ?')
        .bind(group)
        .first<{ n: number }>();
      if ((n?.n ?? 0) >= num(env.MAX_MEMBERS, 40)) throw new Fail('limit-members', 429);
      await env.DB.prepare(
        'INSERT INTO members (group_code, nick_key, nick, secret_hash, joined, active) VALUES (?, ?, ?, ?, ?, ?)',
      )
        .bind(group, key, nick, hash, day, day)
        .run();
    }
    await touchGroup(env, group, day).run();
    return { ok: true };
  },

  /** Replaces the student's aggregates with what the device holds (the device log is primary). */
  async '/push'(env, body, now) {
    const topics = cleanTopics(body.topics);
    if (!topics) throw new Fail('bad-request', 400);
    const { group, key } = await requireStudent(env, body, now);
    const day = berlinDay(now);
    await env.DB.batch([
      env.DB.prepare('DELETE FROM topics WHERE group_code = ? AND nick_key = ?').bind(group, key),
      ...topics.map((t) =>
        env.DB.prepare(
          `INSERT INTO topics (group_code, nick_key, topic_id, attempts, best, last, last_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        ).bind(group, key, t.topicId, t.attempts, t.best, t.last, t.lastAt),
      ),
      env.DB.prepare('UPDATE members SET active = ? WHERE group_code = ? AND nick_key = ?').bind(
        day,
        group,
        key,
      ),
      touchGroup(env, group, day),
    ]);
    return { ok: true };
  },

  /** The student removes everything that is theirs (TPR-04.1). */
  async '/me/delete'(env, body, now) {
    const { group, key } = await requireStudent(env, body, now);
    await env.DB.batch([
      env.DB.prepare('DELETE FROM topics WHERE group_code = ? AND nick_key = ?').bind(group, key),
      env.DB.prepare('DELETE FROM members WHERE group_code = ? AND nick_key = ?').bind(group, key),
    ]);
    return { ok: true };
  },

  async '/teacher/view'(env, body, now) {
    const group = await requireTeacher(env, body, now);
    const g = await env.DB.prepare('SELECT code, created, active FROM groups WHERE code = ?')
      .bind(group)
      .first<{ code: string; created: string; active: string }>();
    const members = await env.DB.prepare(
      'SELECT nick_key, nick, joined, active FROM members WHERE group_code = ? ORDER BY nick_key',
    )
      .bind(group)
      .all<{ nick_key: string; nick: string; joined: string; active: string }>();
    const topics = await env.DB.prepare(
      'SELECT nick_key, topic_id, attempts, best, last, last_at FROM topics WHERE group_code = ?',
    )
      .bind(group)
      .all<{
        nick_key: string;
        topic_id: string;
        attempts: number;
        best: number;
        last: number;
        last_at: string;
      }>();
    await touchGroup(env, group, berlinDay(now)).run();
    return {
      group: g,
      members: members.results.map((m) => ({
        nick: m.nick,
        joined: m.joined,
        active: m.active,
        topics: topics.results
          .filter((t) => t.nick_key === m.nick_key)
          .map((t) => ({
            topicId: t.topic_id,
            attempts: t.attempts,
            best: t.best,
            last: t.last,
            lastAt: t.last_at,
          })),
      })),
    };
  },

  async '/teacher/remove'(env, body, now) {
    const group = await requireTeacher(env, body, now);
    const nick = cleanNick(body.nick);
    if (!nick) throw new Fail('bad-request', 400);
    const key = nickKey(nick);
    await env.DB.batch([
      env.DB.prepare('DELETE FROM topics WHERE group_code = ? AND nick_key = ?').bind(group, key),
      env.DB.prepare('DELETE FROM members WHERE group_code = ? AND nick_key = ?').bind(group, key),
    ]);
    return { ok: true };
  },

  async '/teacher/delete-group'(env, body, now) {
    const group = await requireTeacher(env, body, now);
    await deleteGroups(env, [group]);
    return { ok: true };
  },

  /**
   * A new group code (TPR-04.2): members and their results move along, the old code stops working.
   * Students keep their secret and rejoin with the new code.
   */
  async '/teacher/rotate-group'(env, body, now) {
    const group = await requireTeacher(env, body, now);
    let next = randomCode(6);
    for (let i = 0; i < 5; i++) {
      const taken = await env.DB.prepare('SELECT 1 AS x FROM groups WHERE code = ?').bind(next).first();
      if (!taken) break;
      next = randomCode(6);
    }
    await env.DB.batch([
      env.DB.prepare('UPDATE groups SET code = ? WHERE code = ?').bind(next, group),
      env.DB.prepare('UPDATE members SET group_code = ? WHERE group_code = ?').bind(next, group),
      env.DB.prepare('UPDATE topics SET group_code = ? WHERE group_code = ?').bind(next, group),
      env.DB.prepare('DELETE FROM fails WHERE group_code = ?').bind(group),
    ]);
    return { groupCode: next };
  },

  /** A new teacher code; the old one stops working at once (threat T9). */
  async '/teacher/rotate'(env, body, now) {
    const group = await requireTeacher(env, body, now);
    const teacherCode = randomCode(20);
    await env.DB.prepare('UPDATE groups SET teacher_hash = ? WHERE code = ?')
      .bind(await sha256Hex(`teacher:${teacherCode}`), group)
      .run();
    return { teacherCode };
  },
};

export async function deleteGroups(env: Env, groups: string[]) {
  const stmts = groups.flatMap((g) => [
    env.DB.prepare('DELETE FROM topics WHERE group_code = ?').bind(g),
    env.DB.prepare('DELETE FROM members WHERE group_code = ?').bind(g),
    env.DB.prepare('DELETE FROM fails WHERE group_code = ?').bind(g),
    env.DB.prepare('DELETE FROM groups WHERE code = ?').bind(g),
  ]);
  if (stmts.length) await env.DB.batch(stmts);
}

/** Daily clean-up (TPR-05): idle students, idle groups, everything after the hard end. */
export async function cleanup(env: Env, now = new Date()) {
  await ensureSchema(env);
  const today = berlinDay(now);
  const hardEnd = env.HARD_END ?? '2027-07-31';
  if (today >= hardEnd) {
    const all = await env.DB.prepare('SELECT code FROM groups').all<{ code: string }>();
    await deleteGroups(env, all.results.map((r) => r.code));
    await env.DB.prepare('DELETE FROM fails').run();
    return;
  }
  const stuCut = addDays(today, -num(env.STUDENT_TTL_DAYS, 90));
  const grpCut = addDays(today, -num(env.GROUP_TTL_DAYS, 180));
  const old = await env.DB.prepare('SELECT code FROM groups WHERE active < ?')
    .bind(grpCut)
    .all<{ code: string }>();
  await deleteGroups(env, old.results.map((r) => r.code));
  await env.DB.batch([
    env.DB.prepare(
      'DELETE FROM topics WHERE EXISTS (SELECT 1 FROM members m WHERE m.group_code = topics.group_code AND m.nick_key = topics.nick_key AND m.active < ?)',
    ).bind(stuCut),
    env.DB.prepare('DELETE FROM members WHERE active < ?').bind(stuCut),
    env.DB.prepare('DELETE FROM fails WHERE hour < ?').bind(hourKey(new Date(now.getTime() - 48 * 3600e3))),
  ]);
}
