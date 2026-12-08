import { type CheckBody, CheckFail, check } from './check';
import type { Env } from './env';
import { SpeakFail, type SpeakMeta, speak } from './speak';

const STATUS: Record<string, number> = {
  'bad-request': 400,
  'too-large': 413,
  'too-short': 422,
  'too-long': 413,
  'no-speech': 422,
  'limit-device': 429,
  'limit-total': 429,
  'limit-ip': 429,
  'limit-budget': 429,
  'ai-failed': 502,
};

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

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    const h = cors(req.headers.get('origin'), env);
    if (!h) return new Response('forbidden', { status: 403 });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
    if ((url.pathname !== '/speak' && url.pathname !== '/check') || req.method !== 'POST')
      return json({ error: 'not-found' }, 404, h);

    if (env.RATE) {
      const ip = req.headers.get('cf-connecting-ip') ?? 'unknown';
      if (!(await env.RATE.limit({ key: ip })).success) return json({ error: 'rate' }, 429, h);
    }

    if (url.pathname === '/check') {
      // SCH-04: JSON with the letter; nothing of it is stored or logged
      if (Number(req.headers.get('content-length') ?? 0) > 20_000)
        return json({ error: 'too-long' }, 413, h);
      try {
        const body = (await req.json().catch(() => {
          throw new CheckFail('bad-request');
        })) as CheckBody;
        return json(await check(env, body, req.headers.get('cf-connecting-ip')), 200, h);
      } catch (e) {
        const code = e instanceof CheckFail ? e.code : 'ai-failed';
        const detail = e instanceof CheckFail ? e.detail : undefined;
        return json({ error: code, ...(detail ? { detail } : {}) }, STATUS[code] ?? 500, h);
      }
    }
    const len = Number(req.headers.get('content-length') ?? 0);
    if (len > 1_700_000) return json({ error: 'too-large' }, 413, h);

    try {
      // a body that is not multipart (or is cut off) is a bad request, not an AI failure
      const form = await req.formData().catch(() => {
        throw new SpeakFail('bad-request');
      });
      const file = form.get('audio');
      const metaRaw = form.get('meta');
      if (!(file instanceof Blob) || typeof metaRaw !== 'string')
        throw new SpeakFail('bad-request');
      let meta: SpeakMeta;
      try {
        meta = JSON.parse(metaRaw) as SpeakMeta;
      } catch {
        throw new SpeakFail('bad-request');
      }
      return json(
        await speak(env, await file.arrayBuffer(), meta, req.headers.get('cf-connecting-ip')),
        200,
        h,
      );
    } catch (e) {
      const code = e instanceof SpeakFail ? e.code : 'ai-failed';
      const detail = e instanceof SpeakFail ? e.detail : undefined;
      return json({ error: code, ...(detail ? { detail } : {}) }, STATUS[code] ?? 500, h);
    }
  },
};
