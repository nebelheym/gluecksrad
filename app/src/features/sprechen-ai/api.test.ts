import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, aiDeviceId, consent, history, submitSpeech } from './api';

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  });
});

const task = { teil: 1 as const, points: [{ id: 'name', text: 'Name' }] };

describe('SPA-02 consent', () => {
  it('is not given at first, can be given and reset', () => {
    expect(consent.given()).toBe(false);
    consent.give();
    expect(consent.given()).toBe(true);
    consent.reset();
    expect(consent.given()).toBe(false);
  });
  it('an older text version asks again', () => {
    store.set('startklar_ai_consent_sprechen_v1', JSON.stringify({ v: 0 }));
    expect(consent.given()).toBe(false);
  });
  it('without consent nothing is sent', async () => {
    const f = vi.fn();
    await expect(submitSpeech(new Blob(['x']), 30, 'ru', task, f)).rejects.toBeInstanceOf(ApiError);
    expect(f).not.toHaveBeenCalled();
  });
});

describe('SPA-04 client', () => {
  it('device id is stable and random', () => {
    const a = aiDeviceId();
    expect(a).toMatch(/^[0-9a-f-]{36}$/);
    expect(aiDeviceId()).toBe(a);
  });
  it('sends audio and meta without names, and maps server errors', async () => {
    consent.give();
    const f = vi.fn(
      async () => new Response(JSON.stringify({ error: 'limit-device' }), { status: 429 }),
    );
    await expect(submitSpeech(new Blob(['x']), 30, 'ru', task, f as never)).rejects.toMatchObject({
      code: 'limit-device',
    });
    const form = (f.mock.calls[0] as unknown as [string, { body: FormData }])[1].body;
    const meta = JSON.parse(form.get('meta') as string);
    expect(Object.keys(meta).sort()).toEqual(['deviceId', 'durationSec', 'lang', 'task']);
  });
  it('no network is reported as offline', async () => {
    consent.give();
    const f = vi.fn(async () => {
      throw new TypeError('x');
    });
    await expect(submitSpeech(new Blob(['x']), 30, 'ru', task, f as never)).rejects.toMatchObject({
      code: 'offline',
    });
  });
  it('keeps only the last 10 results', () => {
    for (let i = 0; i < 12; i++)
      history.add({ at: String(i), teil: 1, title: 't', result: {} as never });
    expect(history.list()).toHaveLength(10);
    expect(history.list()[0]?.at).toBe('11');
  });
});
