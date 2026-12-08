import { beforeEach, describe, expect, it } from 'vitest';
import { cleanup } from '../src/app';
import type { Env } from '../src/env';
import { handle } from '../src/index';
import { makeD1 } from './d1shim';

const ORIGIN = 'http://localhost:5173';
const S1 = 'a'.repeat(64);
const S2 = 'b'.repeat(64);
let env: Env;
let now: Date;

async function call(path: string, body: unknown, ip = '1.1.1.1', origin = ORIGIN) {
  const res = await handle(
    new Request(`https://x.test${path}`, {
      method: 'POST',
      headers: { origin, 'cf-connecting-ip': ip },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
    env,
    now,
  );
  return { status: res.status, body: (await res.json().catch(() => null)) as any };
}

const topic = (id: string, extra = {}) => ({
  topicId: id,
  attempts: 2,
  best: 90,
  last: 80,
  lastAt: '2026-12-08',
  ...extra,
});

async function makeGroup() {
  const r = await call('/group/create', { creatorCode: 'owner' });
  return r.body as { groupCode: string; teacherCode: string };
}

beforeEach(() => {
  env = { DB: makeD1(), ALLOWED_ORIGINS: `https://nebelheym.github.io,${ORIGIN}`, GROUP_CREATE_CODE: 'owner' };
  now = new Date('2026-12-08T10:00:00Z');
});

describe('TPR-06 access and creation', () => {
  it('TPR-06.3 only the owner code creates a group', async () => {
    expect((await call('/group/create', { creatorCode: 'nope' })).status).toBe(403);
    const g = await makeGroup();
    expect(g.groupCode).toMatch(/^[A-Z0-9]{6}$/);
    expect(g.teacherCode).toMatch(/^[A-Z0-9]{20}$/);
  });
  it('TPR-06.3 group limit', async () => {
    env.MAX_GROUPS = '1';
    await makeGroup();
    expect((await call('/group/create', { creatorCode: 'owner' })).status).toBe(429);
  });
  it('threat T11 foreign origin is refused', async () => {
    expect((await call('/join', {}, '1.1.1.1', 'https://evil.test')).status).toBe(403);
  });
  it('TPR-06 body over 32 KB is refused, bad JSON is a 400', async () => {
    expect((await call('/join', 'x'.repeat(40_000))).status).toBe(413);
    expect((await call('/join', '{oops')).status).toBe(400);
  });
});

describe('TPR-01/02 join and push', () => {
  it('TPR-01 unknown group and wrong code look the same', async () => {
    const g = await makeGroup();
    const a = await call('/join', { groupCode: 'ZZZZZZ', nick: 'Anna', secret: S1 });
    const b = await call('/teacher/view', { groupCode: g.groupCode, teacherCode: 'A'.repeat(20) });
    expect(a.status).toBe(403);
    expect(b.status).toBe(403);
    expect(a.body).toEqual(b.body);
  });
  it('TPR-02.2 a taken nick needs the same secret, case-insensitive', async () => {
    const g = await makeGroup();
    expect((await call('/join', { groupCode: g.groupCode, nick: 'Anna', secret: S1 })).status).toBe(200);
    expect((await call('/join', { groupCode: g.groupCode, nick: 'anna', secret: S2 })).status).toBe(409);
    expect((await call('/join', { groupCode: g.groupCode, nick: 'ANNA', secret: S1 })).status).toBe(200);
  });
  it('T10 nick with markup or over 20 chars is refused', async () => {
    const g = await makeGroup();
    for (const nick of ['<b>x</b>', 'a'.repeat(21), '', 'x"y'])
      expect((await call('/join', { groupCode: g.groupCode, nick, secret: S1 })).status).toBe(400);
  });
  it('TPR-06.2 member limit', async () => {
    env.MAX_MEMBERS = '1';
    const g = await makeGroup();
    await call('/join', { groupCode: g.groupCode, nick: 'A', secret: S1 });
    expect((await call('/join', { groupCode: g.groupCode, nick: 'B', secret: S2 })).status).toBe(429);
  });
  it('T3 only the owner of the nick can push', async () => {
    const g = await makeGroup();
    await call('/join', { groupCode: g.groupCode, nick: 'Anna', secret: S1 });
    const bad = await call('/push', { groupCode: g.groupCode, nick: 'Anna', secret: S2, topics: [topic('a')] });
    expect(bad.status).toBe(403);
    const ok = await call('/push', { groupCode: g.groupCode, nick: 'Anna', secret: S1, topics: [topic('a')] });
    expect(ok.status).toBe(200);
  });
  it('TPR-03.2 bad topics are rejected, nothing extra is stored', async () => {
    const g = await makeGroup();
    await call('/join', { groupCode: g.groupCode, nick: 'Anna', secret: S1 });
    const base = { groupCode: g.groupCode, nick: 'Anna', secret: S1 };
    for (const topics of [
      [topic('a', { best: 101 })],
      [topic('a b')],
      [topic('a', { lastAt: 'yesterday' })],
      [topic('a'), topic('a')],
      Array.from({ length: 201 }, (_, i) => topic(`t${i}`)),
      'x',
    ])
      expect((await call('/push', { ...base, topics })).status).toBe(400);
    await call('/push', { ...base, topics: [{ ...topic('a'), answer: 'secret text' }] });
    const view = await call('/teacher/view', { groupCode: g.groupCode, teacherCode: g.teacherCode });
    expect(JSON.stringify(view.body)).not.toContain('secret text');
  });
});

describe('TPR-03/04 teacher view and deletion', () => {
  it('TPR-03.3 teacher sees nicks and aggregates; push replaces the previous state', async () => {
    const g = await makeGroup();
    const base = { groupCode: g.groupCode, nick: 'Anna', secret: S1 };
    await call('/join', base);
    await call('/push', { ...base, topics: [topic('a'), topic('b')] });
    await call('/push', { ...base, topics: [topic('a', { last: 50 })] });
    const v = await call('/teacher/view', { groupCode: g.groupCode, teacherCode: g.teacherCode });
    expect(v.status).toBe(200);
    expect(v.body.members).toHaveLength(1);
    expect(v.body.members[0].nick).toBe('Anna');
    expect(v.body.members[0].topics).toEqual([
      { topicId: 'a', attempts: 2, best: 90, last: 50, lastAt: '2026-12-08' },
    ]);
  });
  it('TPR-03 a student secret does not open the teacher view; group code alone neither', async () => {
    const g = await makeGroup();
    expect((await call('/teacher/view', { groupCode: g.groupCode, teacherCode: S1.slice(0, 20).toUpperCase() })).status).toBe(403);
    expect((await call('/teacher/view', { groupCode: g.groupCode })).status).toBe(400);
  });
  it('TPR-04.1 student deletes own data', async () => {
    const g = await makeGroup();
    const base = { groupCode: g.groupCode, nick: 'Anna', secret: S1 };
    await call('/join', base);
    await call('/push', { ...base, topics: [topic('a')] });
    expect((await call('/me/delete', base)).status).toBe(200);
    const v = await call('/teacher/view', { groupCode: g.groupCode, teacherCode: g.teacherCode });
    expect(v.body.members).toEqual([]);
    const rows = (env.DB as any)._raw.prepare('SELECT COUNT(*) AS n FROM topics').get();
    expect(rows.n).toBe(0);
  });
  it('TPR-04.2 teacher removes a student and deletes the group', async () => {
    const g = await makeGroup();
    const t = { groupCode: g.groupCode, teacherCode: g.teacherCode };
    await call('/join', { groupCode: g.groupCode, nick: 'Anna', secret: S1 });
    await call('/join', { groupCode: g.groupCode, nick: 'Ben', secret: S2 });
    await call('/teacher/remove', { ...t, nick: 'Anna' });
    expect((await call('/teacher/view', t)).body.members.map((m: any) => m.nick)).toEqual(['Ben']);
    expect((await call('/teacher/delete-group', t)).status).toBe(200);
    expect((await call('/teacher/view', t)).status).toBe(403);
    expect((await call('/join', { groupCode: g.groupCode, nick: 'C', secret: S1 })).status).toBe(403);
  });
  it('TPR-04.2 rotating the teacher code kills the old one (T9)', async () => {
    const g = await makeGroup();
    const t = { groupCode: g.groupCode, teacherCode: g.teacherCode };
    const r = await call('/teacher/rotate', t);
    expect(r.body.teacherCode).not.toBe(g.teacherCode);
    expect((await call('/teacher/view', t)).status).toBe(403);
    expect((await call('/teacher/view', { ...t, teacherCode: r.body.teacherCode })).status).toBe(200);
  });
});

describe('TPR-04.2 new group code', () => {
  it('members and results move to the new code, the old code is dead, the secret still works', async () => {
    const g = await makeGroup();
    const t = { groupCode: g.groupCode, teacherCode: g.teacherCode };
    const base = { groupCode: g.groupCode, nick: 'Anna', secret: S1 };
    await call('/join', base);
    await call('/push', { ...base, topics: [topic('a')] });
    const r = await call('/teacher/rotate-group', t);
    expect(r.status).toBe(200);
    const next = r.body.groupCode as string;
    expect(next).toMatch(/^[A-Z0-9]{6}$/);
    expect(next).not.toBe(g.groupCode);
    expect((await call('/join', { ...base, nick: 'Ben', secret: S2 })).status).toBe(403);
    expect((await call('/teacher/view', t)).status).toBe(403);
    expect((await call('/join', { ...base, groupCode: next })).status).toBe(200);
    const v = await call('/teacher/view', { groupCode: next, teacherCode: g.teacherCode });
    expect(v.body.members[0].topics).toHaveLength(1);
  });
  it('needs the teacher code', async () => {
    const g = await makeGroup();
    expect((await call('/teacher/rotate-group', { groupCode: g.groupCode, teacherCode: 'A'.repeat(20) })).status).toBe(403);
  });
});

describe('TPR-06.1 guessing is locked per group', () => {
  it('after 20 wrong codes in an hour the group is locked, even for the right code', async () => {
    const g = await makeGroup();
    for (let i = 0; i < 20; i++)
      await call('/teacher/view', { groupCode: g.groupCode, teacherCode: 'A'.repeat(20) });
    const r = await call('/teacher/view', { groupCode: g.groupCode, teacherCode: g.teacherCode });
    expect(r.status).toBe(429);
    now = new Date('2026-12-08T11:30:00Z'); // next hour
    expect((await call('/teacher/view', { groupCode: g.groupCode, teacherCode: g.teacherCode })).status).toBe(200);
  });
  it('SEC-07 a removed student who keeps pushing does not lock the group', async () => {
    const g = await makeGroup();
    const base = { groupCode: g.groupCode, nick: 'Anna', secret: S1 };
    await call('/join', base);
    await call('/teacher/remove', { groupCode: g.groupCode, teacherCode: g.teacherCode, nick: 'Anna' });
    for (let i = 0; i < 25; i++) expect((await call('/push', { ...base, topics: [] })).status).toBe(403);
    expect((await call('/teacher/view', { groupCode: g.groupCode, teacherCode: g.teacherCode })).status).toBe(200);
    expect((await call('/join', { groupCode: g.groupCode, nick: 'Ben', secret: S2 })).status).toBe(200);
  });
  it('SEC-07 wrong secrets for another nick do not lock the group', async () => {
    const g = await makeGroup();
    await call('/join', { groupCode: g.groupCode, nick: 'Anna', secret: S1 });
    for (let i = 0; i < 25; i++)
      await call('/push', { groupCode: g.groupCode, nick: 'Anna', secret: S2, topics: [] });
    expect((await call('/push', { groupCode: g.groupCode, nick: 'Anna', secret: S1, topics: [] })).status).toBe(200);
  });
  it('a teacher-code lock does not stop students from joining or pushing', async () => {
    const g = await makeGroup();
    for (let i = 0; i < 20; i++)
      await call('/teacher/view', { groupCode: g.groupCode, teacherCode: 'A'.repeat(20) });
    expect((await call('/join', { groupCode: g.groupCode, nick: 'Anna', secret: S1 })).status).toBe(200);
  });
  it('per-IP limiter answers 429', async () => {
    env.RATE = { limit: async () => ({ success: false }) };
    expect((await call('/join', {})).status).toBe(429);
  });
});

describe('TPR-06.1 limiter buckets', () => {
  const lim = (ok: boolean, hits: string[], name: string) => ({
    limit: async () => {
      hits.push(name);
      return { success: ok };
    },
  });
  it('a class behind one IP: /join uses the roomy bucket, teacher routes the strict one, /push neither', async () => {
    const hits: string[] = [];
    env.JOIN_RATE = lim(true, hits, 'join');
    env.LOGIN_RATE = lim(true, hits, 'login');
    const g = await makeGroup();
    hits.length = 0;
    await call('/join', { groupCode: g.groupCode, nick: 'Anna', secret: S1 });
    await call('/push', { groupCode: g.groupCode, nick: 'Anna', secret: S1, topics: [] });
    await call('/teacher/view', { groupCode: g.groupCode, teacherCode: g.teacherCode });
    expect(hits).toEqual(['join', 'login']);
  });
  it('an exhausted join bucket answers 429, the strict bucket does not touch /join', async () => {
    const hits: string[] = [];
    env.JOIN_RATE = lim(false, hits, 'join');
    env.LOGIN_RATE = lim(false, hits, 'login');
    expect((await call('/join', {})).status).toBe(429);
    expect(hits).toEqual(['join']);
  });
});

describe('TPR-05 retention', () => {
  const rows = (t: string) => (env.DB as any)._raw.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get().n;
  it('idle students go after 90 days, idle groups after 180', async () => {
    const g = await makeGroup();
    const base = { groupCode: g.groupCode, nick: 'Anna', secret: S1 };
    await call('/join', base);
    await call('/push', { ...base, topics: [topic('a')] });
    await call('/join', { groupCode: g.groupCode, nick: 'Ben', secret: S2 });
    (env.DB as any)._raw.exec("UPDATE members SET active='2026-12-01' WHERE nick='Anna'");
    await cleanup(env, new Date('2027-03-15T10:00:00Z'));
    expect(rows('members')).toBe(0); // both idle > 90 days
    expect(rows('topics')).toBe(0);
    expect(rows('groups')).toBe(1);
    await cleanup(env, new Date('2027-07-01T10:00:00Z'));
    expect(rows('groups')).toBe(0);
  });
  it('active students stay', async () => {
    const g = await makeGroup();
    await call('/join', { groupCode: g.groupCode, nick: 'Anna', secret: S1 });
    await cleanup(env, new Date('2027-01-15T10:00:00Z'));
    expect(rows('members')).toBe(1);
  });
  it('TPR-05 everything goes after the hard end 31.07.2027', async () => {
    const g = await makeGroup();
    await call('/join', { groupCode: g.groupCode, nick: 'Anna', secret: S1 });
    env.STUDENT_TTL_DAYS = '9999';
    env.GROUP_TTL_DAYS = '9999';
    await cleanup(env, new Date('2027-07-31T03:17:00Z'));
    expect(rows('groups')).toBe(0);
    expect(rows('members')).toBe(0);
  });
  it('TPR-05 from the hard end on, nothing is accepted', async () => {
    const g = await makeGroup();
    now = new Date('2027-07-31T08:00:00Z');
    expect((await call('/join', { groupCode: g.groupCode, nick: 'Anna', secret: S1 })).status).toBe(403);
    expect((await call('/group/create', { creatorCode: 'owner' })).status).toBe(403);
  });
});
