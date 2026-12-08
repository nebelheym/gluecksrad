import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { db } from '../features/questions/db';
import { applyPayload, type BridgePayload, isBridgePayload } from './migrate';

const mem = () => {
  const m = new Map<string, string>();
  return { m, setItem: (k: string, v: string) => void m.set(k, v) };
};

describe('migration from the old address', () => {
  it('rejects messages that are not the bridge payload', () => {
    expect(isBridgePayload(null)).toBe(false);
    expect(isBridgePayload({ type: 'other' })).toBe(false);
    expect(isBridgePayload({ type: 'flinki-bridge', v: 1, ls: {}, attempts: [], photos: [] })).toBe(
      true,
    );
  });

  it('copies only our own keys, skips tokens, and stores attempts without duplicates', async () => {
    const st = mem();
    const attempt = {
      id: 'a1',
      setId: 's',
      setVersion: 1,
      questionId: 'q',
      answer: '1',
      correct: true,
      createdAt: 'x',
    };
    const p = {
      type: 'flinki-bridge',
      v: 1,
      ls: {
        startklar_v1: '{"v":1}',
        gluecksrad_v5: '{}',
        startklar_sync_token: 'secret',
        other_site_key: 'x',
      },
      attempts: [attempt],
      photos: [],
    } as unknown as BridgePayload;
    const r = await applyPayload(p, st);
    await applyPayload(p, st);
    expect([...st.m.keys()].sort()).toEqual(['gluecksrad_v5', 'startklar_v1']);
    expect(r).toEqual({ keys: 2, attempts: 1 });
    expect(await db.attempts.count()).toBe(1);
  });
});
