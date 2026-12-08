import { describe, expect, it, vi } from 'vitest';
import type { Env } from '../src/env';
import worker from '../src/index';
import { berlinDay, NEURONS_TEXT_RESERVE, sttNeurons, textNeurons } from '../src/limits';
import { MAX_AUDIO_BYTES } from '../src/speak';

const ORIGIN = 'https://nebelheym.github.io';
const task = {
  teil: 1 as const,
  points: ['name', 'wohnort'].map((id) => ({ id, text: id })),
};
const GOOD = {
  points: [
    { id: 'name', status: 'yes', note: 'ok' },
    { id: 'wohnort', status: 'yes', note: 'ok' },
  ],
  criteria: Object.fromEntries(
    ['task', 'vocabulary', 'correctness', 'fluency'].map((k) => [k, { level: 'b1', note: 'n' }]),
  ),
  errors: [],
  tip: 'tip',
};
const WORDS = 'Ich heiße Anna und ich wohne seit zwei Jahren in Berlin mit meiner Familie';

function makeEnv(over: Partial<Env> = {}, ai?: (m: string, i: unknown) => unknown) {
  const store = new Map<string, string>();
  const run = vi.fn(async (m: string, i: unknown) =>
    ai ? ai(m, i) : m.includes('whisper') ? { text: WORDS } : { response: GOOD },
  );
  const env = {
    AI: { run },
    LIMITS: {
      get: async (k: string) => store.get(k) ?? null,
      put: async (k: string, v: string) => void store.set(k, v),
    },
    ALLOWED_ORIGINS: `${ORIGIN},http://localhost:5173`,
    ...over,
  } as Env;
  return { env, store, run };
}

function req(
  opts: {
    size?: number;
    dur?: number;
    device?: string;
    origin?: string;
    t?: unknown;
    ip?: string;
  } = {},
) {
  const form = new FormData();
  form.set(
    'audio',
    new Blob([new Uint8Array(opts.size ?? 1000)], { type: 'audio/webm' }),
    'a.webm',
  );
  form.set(
    'meta',
    JSON.stringify({
      deviceId: opts.device ?? 'dev-1',
      lang: 'ru',
      durationSec: opts.dur ?? 40,
      task: opts.t ?? task,
    }),
  );
  return new Request('https://x/speak', {
    method: 'POST',
    body: form,
    headers: { origin: opts.origin ?? ORIGIN, ...(opts.ip ? { 'cf-connecting-ip': opts.ip } : {}) },
  });
}

describe('SPA-04 /speak', () => {
  it('returns transcript and analysis and stores only counters', async () => {
    const { env, store } = makeEnv();
    const r = await worker.fetch(req(), env);
    expect(r.status).toBe(200);
    const body = (await r.json()) as { transcript: string; remaining: number };
    expect(body.transcript).toBe(WORDS);
    expect(body.remaining).toBe(4);
    for (const [k, v] of store) {
      expect(k).toMatch(/^day:\d{4}-\d{2}-\d{2}:(spk:[0-9a-f]{64}|spk-total|neurons)$/);
      expect(v).toMatch(/^\d+$/);
      expect(k).not.toContain('dev-1');
    }
  });

  it('refuses the 6th recording of a device without calling AI', async () => {
    const { env, run } = makeEnv();
    for (let i = 0; i < 5; i++) expect((await worker.fetch(req(), env)).status).toBe(200);
    run.mockClear();
    const r = await worker.fetch(req(), env);
    expect(r.status).toBe(429);
    expect(((await r.json()) as { error: string }).error).toBe('limit-device');
    expect(run).not.toHaveBeenCalled();
  });

  it('refuses everyone at the project total', async () => {
    const { env, store, run } = makeEnv();
    store.set(`day:${berlinDay()}:spk-total`, '40');
    const r = await worker.fetch(req({ device: 'new' }), env);
    expect(((await r.json()) as { error: string }).error).toBe('limit-total');
    expect(run).not.toHaveBeenCalled();
  });

  it('stops at the shared neuron budget', async () => {
    const { env, store, run } = makeEnv();
    store.set(`day:${berlinDay()}:neurons`, '8950');
    const r = await worker.fetch(req(), env);
    expect(((await r.json()) as { error: string }).error).toBe('limit-budget');
    expect(run).not.toHaveBeenCalled();
  });

  it('rejects audio over 1.5 MB before any AI call', async () => {
    const { env, run } = makeEnv();
    const r = await worker.fetch(req({ size: MAX_AUDIO_BYTES + 1 }), env);
    expect(r.status).toBe(413);
    expect(run).not.toHaveBeenCalled();
  });

  it('rejects a foreign Origin', async () => {
    const { env, run } = makeEnv();
    const r = await worker.fetch(req({ origin: 'https://evil.example' }), env);
    expect(r.status).toBe(403);
    expect(run).not.toHaveBeenCalled();
  });

  const day = () => berlinDay();
  const onlyNeurons = (store: Map<string, string>, n: number) => {
    expect([...store.keys()]).toEqual([`day:${day()}:neurons`]);
    expect(store.get(`day:${day()}:neurons`)).toBe(String(n));
  };

  it('does not charge the device when Whisper fails, but counts the neurons (SEC-07)', async () => {
    const { env, store } = makeEnv({}, () => {
      throw new Error('boom');
    });
    const r = await worker.fetch(req(), env);
    expect(r.status).toBe(502);
    onlyNeurons(store, sttNeurons(40));
  });

  it('does not call the text model or charge when almost nothing was said', async () => {
    const { env, store, run } = makeEnv({}, () => ({ text: 'Äh' }));
    const r = await worker.fetch(req(), env);
    expect(((await r.json()) as { error: string }).error).toBe('no-speech');
    expect(run).toHaveBeenCalledTimes(1);
    onlyNeurons(store, sttNeurons(40));
  });

  it('tries every JSON format on a bad reply, then fails without charging', async () => {
    const { env, store, run } = makeEnv({}, (m) =>
      m.includes('whisper') ? { text: WORDS } : { response: '{"x":1}' },
    );
    const r = await worker.fetch(req(), env);
    expect(r.status).toBe(502);
    expect(run).toHaveBeenCalledTimes(4); // whisper + 3 formats
    onlyNeurons(store, sttNeurons(40) + 3 * NEURONS_TEXT_RESERVE); // no usage reported: worst case stays charged
  });

  it('SEC-07: silent recordings cannot spend the quota past the neuron cap', async () => {
    const { env, store, run } = makeEnv({}, () => ({ text: '' }));
    store.set(`day:${day()}:neurons`, '8800');
    for (let i = 0; i < 5; i++) await worker.fetch(req({ device: `bot-${i}` }), env);
    expect(run).toHaveBeenCalledTimes(1); // 8800 + Whisper only; the next call would not leave room for a text attempt
  });

  it('SEC-07: rejects an oversized or malformed task before any AI call', async () => {
    const { env, run } = makeEnv();
    const long = { teil: 1, points: [{ id: 'x', text: 'a'.repeat(5000) }] };
    const many = {
      teil: 1,
      points: Array.from({ length: 50 }, (_, i) => ({ id: `p${i}`, text: 't' })),
    };
    for (const t of [
      long,
      many,
      { teil: 3, points: task.points },
      { teil: 1, points: [{ id: 1 }] },
    ]) {
      expect((await worker.fetch(req({ t }), env)).status).toBe(400);
    }
    expect(run).not.toHaveBeenCalled();
  });

  it('caps task level when two points are missing', async () => {
    const bad = {
      ...GOOD,
      points: GOOD.points.map((p) => ({ ...p, status: 'no' })),
    };
    const { env } = makeEnv({}, (m) =>
      m.includes('whisper') ? { text: WORDS } : { response: bad },
    );
    const r = await worker.fetch(req(), env);
    const body = (await r.json()) as { analysis: { criteria: { task: { level: string } } } };
    expect(body.analysis.criteria.task.level).toBe('below-a2');
  });

  it('rejects a recording shorter than 15 seconds', async () => {
    const { env, run } = makeEnv();
    const r = await worker.fetch(req({ dur: 5 }), env);
    expect(r.status).toBe(422);
    expect(run).not.toHaveBeenCalled();
  });

  it('answers 400 bad-request, not 502, when the body is not multipart', async () => {
    const { env, run } = makeEnv();
    const r = await worker.fetch(
      new Request('https://x/speak', {
        method: 'POST',
        body: '{"a":1}',
        headers: { origin: ORIGIN, 'content-type': 'application/json' },
      }),
      env,
    );
    expect(r.status).toBe(400);
    expect(((await r.json()) as { error: string }).error).toBe('bad-request');
    expect(run).not.toHaveBeenCalled();
  });

  it('reads OpenAI-style `choices` replies (newer Workers AI models)', async () => {
    const { env } = makeEnv({}, (m) =>
      m.includes('whisper')
        ? { text: WORDS }
        : { choices: [{ message: { content: JSON.stringify(GOOD) } }] },
    );
    expect((await worker.fetch(req(), env)).status).toBe(200);
  });

  it('falls back to other JSON formats when the model rejects the schema parameter', async () => {
    let tries = 0;
    const { env } = makeEnv({}, (m, i) => {
      if (m.includes('whisper')) return { text: WORDS };
      tries++;
      if ('response_format' in (i as object)) throw new Error('5006: bad response_format');
      return { response: JSON.stringify(GOOD) };
    });
    expect((await worker.fetch(req(), env)).status).toBe(200);
    expect(tries).toBe(3);
  });

  it('reports where it failed, without user content', async () => {
    const { env } = makeEnv({}, () => {
      throw new Error('3010: Invalid audio');
    });
    const r = await worker.fetch(req(), env);
    const b = (await r.json()) as { error: string; detail: string };
    expect(b.error).toBe('ai-failed');
    expect(b.detail).toBe('speech: 3010: Invalid audio');
  });

  it('accepts a chatty, differently-cased reply (fences, "Yes", "B1", wrapped in text)', async () => {
    const fence = '`'.repeat(3);
    const json = JSON.stringify({
      points: [
        { id: 'NAME', status: 'Yes', note: 'ok' },
        { id: 'Wohnort', status: 'Teilweise', note: 'kurz' },
      ],
      criteria: {
        task: { level: 'B1', note: 'n' },
        vocabulary: { level: 'A2', note: 'n' },
        correctness: { level: 'unter A2', note: 'n' },
        fluency: { level: 'Below A2', note: 'n' },
      },
      errors: [{ fragment: 'ich bin wohne', correction: 'ich wohne', explanation: 'x' }],
      tip: 'Sprich länger.',
    });
    const chatty = `Hier ist die Bewertung:\n${fence}json\n${json}\n${fence}\nViel Erfolg!`;
    const { env } = makeEnv({}, (m) =>
      m.includes('whisper') ? { text: WORDS } : { choices: [{ message: { content: chatty } }] },
    );
    const r = await worker.fetch(req(), env);
    expect(r.status).toBe(200);
    const b = (await r.json()) as {
      analysis: {
        points: { id: string; status: string }[];
        criteria: Record<string, { level: string }>;
      };
    };
    expect(b.analysis.points.map((p) => p.status)).toEqual(['yes', 'partly']);
    expect(b.analysis.criteria.task?.level).toBe('b1');
    expect(b.analysis.criteria.correctness?.level).toBe('below-a2');
    expect(b.analysis.criteria.fluency?.level).toBe('below-a2');
  });

  it('accepts content as a list of text parts and matches points by position', async () => {
    const body = JSON.stringify({
      ...GOOD,
      points: [
        { id: 'p1', status: 'yes', note: '' },
        { id: 'p2', status: 'yes', note: '' },
      ],
    });
    const { env } = makeEnv({}, (m) =>
      m.includes('whisper')
        ? { text: WORDS }
        : { choices: [{ message: { content: [{ type: 'text', text: body }] } }] },
    );
    expect((await worker.fetch(req(), env)).status).toBe(200);
  });

  it('describes the shape of an unusable reply in detail (reasoning model, cut off), without its text', async () => {
    const { env } = makeEnv({}, (m) =>
      m.includes('whisper')
        ? { text: WORDS }
        : {
            id: 'x',
            choices: [
              {
                finish_reason: 'length',
                message: {
                  role: 'assistant',
                  content: null,
                  reasoning_content: 'Let me think about Anna...',
                },
              },
            ],
            usage: { completion_tokens: 3000 },
          },
    );
    const r = await worker.fetch(req(), env);
    const b = (await r.json()) as { detail: string };
    expect(r.status).toBe(502);
    expect(b.detail).toContain('finish=length');
    expect(b.detail).toContain('content=null');
    expect(b.detail).toContain('reasoning=str');
    expect(b.detail).not.toContain('Anna');
    expect(b.detail.length).toBeLessThanOrEqual(900);
  });

  it('SEC-07: reserves the worst case for the text call and settles to the reported usage', async () => {
    const usage = { prompt_tokens: 1000, completion_tokens: 600 };
    const { env, store } = makeEnv({}, (m) =>
      m.includes('whisper')
        ? { text: WORDS }
        : { choices: [{ message: { content: JSON.stringify(GOOD) } }], usage },
    );
    const r = await worker.fetch(req(), env);
    expect(r.status).toBe(200);
    expect(store.get(`day:${day()}:neurons`)).toBe(
      String(sttNeurons(40) + textNeurons(usage.prompt_tokens, usage.completion_tokens)),
    );
  });

  it('SEC-07: a reasoning model that burns the whole output budget is charged for it', async () => {
    const usage = { prompt_tokens: 1000, completion_tokens: 3000 };
    const { env, store } = makeEnv({}, (m) =>
      m.includes('whisper')
        ? { text: WORDS }
        : { choices: [{ message: { content: JSON.stringify(GOOD) } }], usage },
    );
    await worker.fetch(req(), env);
    const spent = Number(store.get(`day:${day()}:neurons`)) - sttNeurons(40);
    expect(spent).toBeGreaterThan(80);
    expect(spent).toBeLessThanOrEqual(NEURONS_TEXT_RESERVE);
  });

  it('pentest 07.12: a fresh device ID does not give a fresh quota to the same network', async () => {
    const { env, run } = makeEnv({ SPEAK_PER_IP: '3', SPEAK_TOTAL: '100' } as Partial<Env>);
    for (let i = 0; i < 3; i++)
      expect((await worker.fetch(req({ device: `d-${i}`, ip: '203.0.113.7' }), env)).status).toBe(
        200,
      );
    run.mockClear();
    const r = await worker.fetch(req({ device: 'd-new', ip: '203.0.113.7' }), env);
    expect(r.status).toBe(429);
    expect(((await r.json()) as { error: string }).error).toBe('limit-ip');
    expect(run).not.toHaveBeenCalled();
    // another network is not affected
    expect((await worker.fetch(req({ device: 'd-new', ip: '198.51.100.9' }), env)).status).toBe(
      200,
    );
  });

  it('pentest 07.12: failed or silent requests count against the network too', async () => {
    const { env, run } = makeEnv({ SPEAK_PER_IP: '2' } as Partial<Env>, () => ({ text: '' }));
    for (let i = 0; i < 2; i++)
      await worker.fetch(req({ device: `s-${i}`, ip: '203.0.113.7' }), env);
    run.mockClear();
    const r = await worker.fetch(req({ device: 's-x', ip: '203.0.113.7' }), env);
    expect(((await r.json()) as { error: string }).error).toBe('limit-ip');
    expect(run).not.toHaveBeenCalled();
  });

  it('SEC-09.9: the IP is never a key or a value; only a salted pseudonym, and a different one each day', async () => {
    const { env, store } = makeEnv();
    await worker.fetch(req({ ip: '203.0.113.7' }), env);
    for (const [k, v] of store) {
      expect(k).not.toContain('203.0.113');
      expect(v).not.toContain('203.0.113');
    }
    const ipKeys = [...store.keys()].filter((k) => k.includes(':ip:'));
    expect(ipKeys).toHaveLength(1);
    expect(ipKeys[0]).toMatch(/^day:\d{4}-\d{2}-\d{2}:ip:[0-9a-f]{16}$/);
    // with another day's salt the same IP gives another key
    const { ipPseudonym } = await import('../src/limits');
    expect(await ipPseudonym(env, '203.0.113.7', '2099-01-01')).not.toBe(
      ipKeys[0]?.split(':ip:')[1],
    );
  });

  it('an IPv6 address is counted by its /64', async () => {
    const { networkOf } = await import('../src/limits');
    expect(networkOf('2001:db8:1:2:aaaa:bbbb:cccc:dddd')).toBe(networkOf('2001:db8:1:2::1'));
    expect(networkOf('203.0.113.7')).toBe('203.0.113.7');
  });

  it('tells whether the model reported token usage (no text), so the guard can be checked live', async () => {
    const usage = { prompt_tokens: 900, completion_tokens: 500 };
    const withUsage = makeEnv({}, (m) =>
      m.includes('whisper')
        ? { text: WORDS }
        : { choices: [{ message: { content: JSON.stringify(GOOD) } }], usage },
    );
    const a = (await (await worker.fetch(req(), withUsage.env)).json()) as {
      usageReported: boolean;
    };
    expect(a.usageReported).toBe(true);
    const without = makeEnv();
    const b = (await (await worker.fetch(req(), without.env)).json()) as { usageReported: boolean };
    expect(b.usageReported).toBe(false);
  });
});
