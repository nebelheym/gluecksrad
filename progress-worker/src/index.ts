import { Fail, cleanup, handlers } from './app';
import { ensureSchema } from './db';
import type { Env } from './env';
import { berlinDay } from './util';

const MAX_BODY = 32_768;
/** Routes that try a code get the strict per-IP limit (TPR-06.1). */
const TRIES_CODE = new Set(['/join', '/group/create', '/teacher/view', '/teacher/remove', '/teacher/delete-group', '/teacher/rotate', '/teacher/rotate-group', '/push', '/me/delete']);

function cors(origin: string | null, env: Env): Record<string, string> | null {
  const allowed = env.ALLOWED_ORIGINS.split(',').map((s) => s.trim());
  if (!origin || !allowed.includes(origin)) return null;
  return {
    'access-control-allow-origin': origin,
    'access-control-allow-headers': 'content-type',
    'access-control-allow-methods': 'POST, OPTIONS',
    vary: 'origin',
  };
}

const json = (body: unknown, status: number, h: Record<string, string>) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...h, 'content-type': 'application/json', 'cache-control': 'no-store' },
  });

export async function handle(req: Request, env: Env, now = new Date()): Promise<Response> {
  const url = new URL(req.url);
  const h = cors(req.headers.get('origin'), env);
  if (!h) return new Response('forbidden', { status: 403 });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
  const handler = handlers[url.pathname];
  if (!handler || req.method !== 'POST') return json({ error: 'not-found' }, 404, h);

  const ip = req.headers.get('cf-connecting-ip') ?? 'unknown';
  if (env.RATE && !(await env.RATE.limit({ key: ip })).success) return json({ error: 'rate' }, 429, h);
  // /join: a whole class sits behind one school IP, so a roomy limit; guessing is stopped by the code
  // length and the per-group lock (TPR-06.1). Teacher and creator codes keep the strict limit.
  const bucket = url.pathname === '/join' ? env.JOIN_RATE : url.pathname === '/push' ? undefined : env.LOGIN_RATE;
  if (TRIES_CODE.has(url.pathname) && bucket && !(await bucket.limit({ key: ip })).success)
    return json({ error: 'rate' }, 429, h);

  try {
    // TPR-05: from the hard end on, the service is closed; the cron deletes everything.
    if (berlinDay(now) >= (env.HARD_END ?? '2027-07-31')) throw new Fail('denied', 403);
    if (Number(req.headers.get('content-length') ?? 0) > MAX_BODY) throw new Fail('too-large', 413);
    const text = await req.text();
    if (text.length > MAX_BODY) throw new Fail('too-large', 413);
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      throw new Fail('bad-request', 400);
    }
    if (typeof body !== 'object' || body === null || Array.isArray(body))
      throw new Fail('bad-request', 400);
    await ensureSchema(env);
    return json(await handler(env, body as Record<string, unknown>, now), 200, h);
  } catch (e) {
    if (e instanceof Fail) return json({ error: e.code }, e.status, h);
    return json({ error: 'server' }, 500, h); // nothing about the request is logged
  }
}

export default {
  fetch: (req: Request, env: Env) => handle(req, env),
  scheduled: (_e: unknown, env: Env, ctx: { waitUntil(p: Promise<unknown>): void }) => {
    ctx.waitUntil(cleanup(env));
  },
};
