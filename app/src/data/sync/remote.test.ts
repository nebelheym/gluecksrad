import { describe, expect, it } from 'vitest';
import { AuthError, driveStore } from './remote';

type Call = { url: string; init: RequestInit };
const fakeFetch = (calls: Call[], respond: (c: Call) => Response) =>
  (async (url: string, init: RequestInit = {}) => {
    const c = { url, init };
    calls.push(c);
    return respond(c);
  }) as unknown as typeof fetch;

describe('SYNC-02 Drive transport', () => {
  it('SYNC-02: works only in the hidden app folder, with the bearer token', async () => {
    const calls: Call[] = [];
    const store = driveStore(
      () => 'tok',
      fakeFetch(calls, (c) =>
        c.url.includes('/upload/')
          ? Response.json({ id: 'x1', name: 'attempts-A.json', md5Checksum: 'm' })
          : Response.json({ files: [{ id: 'x1', name: 'attempts-A.json', md5Checksum: 'm' }] }),
      ),
    );
    expect(await store.list()).toEqual([{ id: 'x1', name: 'attempts-A.json', md5: 'm' }]);
    expect(calls[0]?.url).toContain('spaces=appDataFolder');
    expect((calls[0]?.init.headers as Record<string, string> | undefined)?.Authorization).toBe(
      'Bearer tok',
    );

    await store.write('attempts-A.json', '{}');
    expect(calls[1]?.init.method).toBe('POST');
    expect(String(calls[1]?.init.body)).toContain('"parents":["appDataFolder"]');

    await store.write('attempts-A.json', '{}', 'x1');
    expect(calls[2]?.init.method).toBe('PATCH');
    expect(calls[2]?.url).toContain('/files/x1?');
  });

  it('SYNC-02: an expired token gives AuthError', async () => {
    const store = driveStore(
      () => 'old',
      fakeFetch([], () => new Response('', { status: 401 })),
    );
    await expect(store.list()).rejects.toBeInstanceOf(AuthError);
  });
});
