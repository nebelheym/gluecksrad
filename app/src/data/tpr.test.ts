import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  aggregate,
  call,
  cleanNick,
  leaveGroup,
  loadTpr,
  pushProgress,
  saveTpr,
  TprError,
} from './tpr';
import type { Attempt } from './types';

const at = (setId: string, iso: string, correct: boolean): Attempt => ({
  id: Math.random().toString(),
  createdAt: iso,
  deviceId: 'd',
  setId,
  setVersion: 1,
  questionId: 'q',
  answer: '1',
  correct,
});

describe('TPR-03.2 aggregate', () => {
  it('groups by set and day: best day, latest day, answer count', () => {
    const log = [
      at('a2-01', '2026-12-01T10:00:00', true),
      at('a2-01', '2026-12-01T10:01:00', false),
      at('a2-01', '2026-12-05T10:00:00', true),
      at('a2-01', '2026-12-05T10:01:00', true),
      at('a2-01', '2026-12-05T10:02:00', false),
      at('b1-01', '2026-12-03T09:00:00', true),
    ];
    const agg = aggregate(log);
    expect(agg.find((t) => t.topicId === 'a2-01')).toEqual({
      topicId: 'a2-01',
      attempts: 5,
      best: 67,
      last: 67,
      lastAt: '2026-12-05',
    });
    expect(agg.map((t) => t.topicId)).toEqual(['a2-01', 'b1-01']);
  });
  it('TPR-03.2 carries no answers or question ids, only the fixed fields', () => {
    const agg = aggregate([at('a2-01', '2026-12-01T10:00:00', true)]);
    expect(Object.keys(agg[0] as object).sort()).toEqual(
      ['attempts', 'best', 'last', 'lastAt', 'topicId'].sort(),
    );
  });
  it('skips set ids the server would reject; caps at 200 topics', () => {
    expect(aggregate([at('bad id!', '2026-12-01T10:00:00', true)])).toEqual([]);
    const many = Array.from({ length: 250 }, (_, i) => at(`s${i}`, '2026-12-01T10:00:00', true));
    expect(aggregate(many)).toHaveLength(200);
  });
});

describe('TPR nick', () => {
  it('accepts letters and digits, refuses markup and long nicks', () => {
    expect(cleanNick('  Anna  K ')).toBe('Anna K');
    expect(cleanNick('Жанна_1')).toBe('Жанна_1');
    expect(cleanNick('<b>x')).toBeNull();
    expect(cleanNick('a'.repeat(21))).toBeNull();
    expect(cleanNick('')).toBeNull();
  });
});

describe('TPR client', () => {
  it('maps a server error code and a network failure', async () => {
    const bad = (async () =>
      new Response(JSON.stringify({ error: 'denied' }), { status: 403 })) as typeof fetch;
    await expect(call('/join', {}, bad)).rejects.toMatchObject({ code: 'denied' });
    const down = (async () => {
      throw new TypeError('x');
    }) as typeof fetch;
    await expect(call('/join', {}, down)).rejects.toBeInstanceOf(TprError);
    await expect(call('/join', {}, down)).rejects.toMatchObject({ code: 'offline' });
  });
  it('stores and clears the membership', () => {
    const mem = new Map<string, string>();
    const st = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
      removeItem: (k: string) => void mem.delete(k),
    } as unknown as Storage;
    saveTpr({ groupCode: 'ABCDEF', nick: 'Anna', secret: 'x', joinedAt: '', lastPush: '' }, st);
    expect(loadTpr(st)?.groupCode).toBe('ABCDEF');
    saveTpr(null, st);
    expect(loadTpr(st)).toBeNull();
  });
});

describe('SEC-07 audit: a membership the server no longer knows', () => {
  const answer = (status: number, body: unknown) =>
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify(body), { status }));
  const member = () => {
    const mem = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
      removeItem: (k: string) => void mem.delete(k),
    });
    saveTpr({
      groupCode: 'ABCDEF',
      nick: 'Anna',
      secret: 'a'.repeat(64),
      joinedAt: '',
      lastPush: '',
    });
  };
  afterEach(() => vi.unstubAllGlobals());
  it('push refused as denied stops sharing (no endless retries)', async () => {
    member();
    answer(403, { error: 'denied' });
    await expect(pushProgress([])).rejects.toMatchObject({ code: 'denied' });
    expect(loadTpr()).toBeNull();
  });
  it('push that fails for other reasons keeps the membership', async () => {
    member();
    answer(429, { error: 'rate' });
    await expect(pushProgress([])).rejects.toMatchObject({ code: 'rate' });
    expect(loadTpr()).not.toBeNull();
  });
  it('leaving a group that is already gone on the server still turns sharing off', async () => {
    member();
    answer(403, { error: 'denied' });
    await leaveGroup();
    expect(loadTpr()).toBeNull();
  });
});
