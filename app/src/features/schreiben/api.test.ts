import { beforeEach, describe, expect, it, vi } from 'vitest';
import { aufgaben } from '../../content/schreiben';
import { ApiError, checkLetter, consent, drafts } from './api';

const A = aufgaben[0] as (typeof aufgaben)[number];

const TEXT =
  'Sehr geehrte Frau Berger, ich kann nächste Woche leider nicht kommen, weil mein Kind krank ist. Viele Grüße';

describe('SCH-02/03 client', () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    });
  });

  it('never sends without consent', async () => {
    const f = vi.fn();
    await expect(checkLetter(A, TEXT, 'ru', f)).rejects.toBeInstanceOf(ApiError);
    expect(f).not.toHaveBeenCalled();
  });

  it('sends only task, text, language and a random device id', async () => {
    consent.give();
    const f = vi.fn(async () => new Response(JSON.stringify({ overall: 'a2' }), { status: 200 }));
    await checkLetter(A, TEXT, 'tr', f as unknown as typeof fetch);
    const body = JSON.parse(
      (f.mock.calls[0] as unknown as [string, RequestInit])[1].body as string,
    );
    expect(Object.keys(body).sort()).toEqual(['deviceId', 'lang', 'task', 'text']);
    expect(Object.keys(body.task).sort()).toEqual([
      'leitpunkte',
      'recipient',
      'register',
      'situation',
    ]);
    expect(body.deviceId).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('SCH-05: limit error is mapped, fewer than 15 words never sent', async () => {
    consent.give();
    const f = vi.fn(
      async () => new Response(JSON.stringify({ error: 'limit-device' }), { status: 429 }),
    );
    await expect(checkLetter(A, TEXT, 'ru', f as unknown as typeof fetch)).rejects.toMatchObject({
      code: 'limit-device',
    });
    await expect(
      checkLetter(A, 'zu kurz', 'ru', f as unknown as typeof fetch),
    ).rejects.toMatchObject({
      code: 'too-short',
    });
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('SCH-02.4: draft survives and is removed when emptied', () => {
    drafts.set('x', 'Hallo');
    expect(drafts.get('x')).toBe('Hallo');
    drafts.set('x', '');
    expect(drafts.get('x')).toBe('');
  });
});
