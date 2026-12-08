import type { Env } from './env';
import { add, berlinDay, count, IP_TTL, ipPseudonym, sha256Hex } from './limits';
import {
  CHECK_KEYS,
  CHECK_SCHEMA,
  type CheckAnalysis,
  type CheckTask,
  type Level,
  overallLevel,
  systemPrompt,
  userPrompt,
} from './prompt-check';
import { level, reply, shapeOf, status, str, toObject } from './speak';

/** SCH-04: limits of the Schreiben check. */
export const MAX_CHARS = 2000;
export const MIN_WORDS = 15;
const MAX_FIELD = 400;

/** Mistral Small 3.1 (Dec 2026): neurons per input / output token. Others fall back to the usage the platform reports. */
const RATES: Record<string, [number, number]> = {
  '@cf/mistralai/mistral-small-3.1-24b-instruct': [31876 / 1e6, 50488 / 1e6],
  '@cf/openai/gpt-oss-120b': [31818 / 1e6, 68182 / 1e6],
  '@cf/google/gemma-4-26b-a4b-it': [9091 / 1e6, 27273 / 1e6],
};
export const CHECK_MAX_OUT_TOKENS = 1600;
const CHECK_MAX_IN_TOKENS = 2200;
export const DEFAULT_CHECK_MODEL = '@cf/mistralai/mistral-small-3.1-24b-instruct';

const ratesOf = (model: string) => RATES[model] ?? RATES['@cf/openai/gpt-oss-120b'];
/** Worst case of one attempt, reserved before the call (same honest accounting as /speak, SEC-07). */
export const checkReserve = (model: string) => {
  const [i, o] = ratesOf(model);
  return Math.ceil(CHECK_MAX_IN_TOKENS * i + CHECK_MAX_OUT_TOKENS * o);
};
export const checkNeurons = (model: string, usage: unknown): number | null => {
  const u = usage as
    | { prompt_tokens?: number; completion_tokens?: number; neurons?: number }
    | undefined;
  if (typeof u?.neurons === 'number') return Math.ceil(u.neurons);
  if (typeof u?.prompt_tokens !== 'number' || typeof u?.completion_tokens !== 'number') return null;
  const [i, o] = ratesOf(model);
  return Math.ceil(u.prompt_tokens * i + u.completion_tokens * o);
};

export type CheckError =
  | 'bad-request'
  | 'too-long'
  | 'too-short'
  | 'limit-device'
  | 'limit-total'
  | 'limit-budget'
  | 'limit-ip'
  | 'ai-failed';

export class CheckFail extends Error {
  constructor(
    public code: CheckError,
    /** stage and platform error text; never the letter (SCH-04.7) */
    public detail?: string,
  ) {
    super(code);
  }
}

export interface CheckBody {
  deviceId: string;
  lang: string;
  task: CheckTask;
  text: string;
}
export interface CheckResult extends CheckAnalysis {
  remaining: number;
}

const shortStr = (v: unknown, max: number) =>
  typeof v === 'string' && v.trim().length > 0 && v.length <= max;

/** The task comes from the client and goes into the prompt: keep it small and well-formed. */
export function validCheckTask(t: unknown): t is CheckTask {
  const o = t as Partial<CheckTask> | null;
  if (!o || typeof o !== 'object') return false;
  if (!['halbformell', 'formell', 'informell'].includes(o.register as string)) return false;
  if (!shortStr(o.recipient, 120) || !shortStr(o.situation, MAX_FIELD)) return false;
  return (
    Array.isArray(o.leitpunkte) &&
    o.leitpunkte.length === 4 &&
    o.leitpunkte.every((p) => shortStr(p, 160))
  );
}

export const wordCount = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

/** Tolerant reading of the model reply; null only when it is not usable. */
export function parseCheck(raw: unknown, points: string[]): CheckAnalysis | null {
  const o = toObject(raw);
  if (!o) return null;
  const crit = (o.criteria ?? {}) as Record<string, unknown>;
  const criteria = {} as CheckAnalysis['criteria'];
  for (const k of CHECK_KEYS) {
    const c = crit[k] as { level?: unknown; comment?: unknown; note?: unknown } | undefined;
    const lv = level(c?.level);
    if (!lv) return null;
    criteria[k] = { level: lv, comment: str(c?.comment ?? c?.note) };
  }
  const given = Array.isArray(o.leitpunkte) ? (o.leitpunkte as Record<string, unknown>[]) : [];
  const leitpunkte = points.map((point, i) => {
    const p =
      given.length === points.length ? given[i] : given.find((x) => str(x?.point).trim() === point);
    return { point, status: status(p?.status) ?? 'no', comment: str(p?.comment ?? p?.note) };
  });
  const errors = (Array.isArray(o.errors) ? (o.errors as Record<string, unknown>[]) : [])
    .filter((e) => e && typeof e.original === 'string' && typeof e.correction === 'string')
    .filter((e) => str(e.original).trim() !== str(e.correction).trim())
    .slice(0, 8)
    .map((e) => ({
      original: str(e.original),
      correction: str(e.correction),
      explanation: str(e.explanation),
    }));
  // Leitpunkte rule, enforced in code as well as in the prompt (SCH-03.6).
  const missing = leitpunkte.filter((p) => p.status === 'no').length;
  const cap = (max: Level) => {
    const order: Level[] = ['below-a2', 'a2', 'b1'];
    if (order.indexOf(criteria.aufgabenerfuellung.level) > order.indexOf(max))
      criteria.aufgabenerfuellung = { ...criteria.aufgabenerfuellung, level: max };
  };
  if (missing >= 2) cap('below-a2');
  else if (missing === 1) cap('a2');
  return { leitpunkte, criteria, errors, tip: str(o.tip), overall: overallLevel(criteria) };
}

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 300);

const FORMATS: Record<string, unknown>[] = [
  { response_format: { type: 'json_schema', json_schema: CHECK_SCHEMA } },
  {
    response_format: { type: 'json_schema', json_schema: { name: 'check', schema: CHECK_SCHEMA } },
  },
];

const num = (v: string | undefined, d: number) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : d;
};

/** The whole /check flow. The letter lives only in this function's memory (SCH-04.7). */
export async function check(
  env: Env,
  body: CheckBody,
  ip: string | null = null,
): Promise<CheckResult> {
  if (
    !body ||
    !shortStr(body.deviceId, 64) ||
    typeof body.lang !== 'string' ||
    !validCheckTask(body.task)
  )
    throw new CheckFail('bad-request');
  if (typeof body.text !== 'string') throw new CheckFail('bad-request');
  if (body.text.length > MAX_CHARS) throw new CheckFail('too-long');
  if (wordCount(body.text) < MIN_WORDS) throw new CheckFail('too-short');

  const model = env.CHECK_MODEL ?? DEFAULT_CHECK_MODEL;
  const reserve = checkReserve(model);
  const day = berlinDay();
  const deviceKey = `day:${day}:chk:${await sha256Hex(body.deviceId)}`;
  const totalKey = `day:${day}:chk-total`;
  const neuronKey = `day:${day}:neurons`;
  const perDevice = num(env.CHECK_PER_DEVICE, 5);
  if ((await count(env, neuronKey)) + reserve > num(env.NEURON_CAP, 9000))
    throw new CheckFail('limit-budget');
  if ((await count(env, totalKey)) >= num(env.CHECK_TOTAL, 200)) throw new CheckFail('limit-total');
  const used = await count(env, deviceKey);
  if (used >= perDevice) throw new CheckFail('limit-device');
  // second barrier: a new device ID is free, a new network is not (SEC-09.9, same as /speak)
  if (ip) {
    const ipKey = `day:${day}:ipchk:${await ipPseudonym(env, ip, day)}`;
    if ((await count(env, ipKey)) >= num(env.CHECK_PER_IP, 200)) throw new CheckFail('limit-ip');
    // counted before the AI call: failed calls burn neurons too
    await add(env, ipKey, 1, IP_TTL);
  }

  const notes: string[] = [];
  for (const format of FORMATS) {
    // every model call counts against the shared neuron guard, failed or not (SEC-07)
    await add(env, neuronKey, reserve);
    try {
      const out = await env.AI.run(model, {
        messages: [
          { role: 'system', content: systemPrompt(body.lang) },
          { role: 'user', content: userPrompt(body.task, body.text) },
        ],
        ...format,
        max_tokens: CHECK_MAX_OUT_TOKENS,
        temperature: 0.2,
      });
      const real = checkNeurons(model, (out as { usage?: unknown } | null)?.usage);
      // settle to the real cost both ways: a long non-Latin letter can cost more than the reserve (SEC-07)
      if (real !== null && real !== reserve) await add(env, neuronKey, real - reserve);
      const a = parseCheck(reply(out), body.task.leitpunkte);
      if (a) {
        await add(env, deviceKey, 1);
        await add(env, totalKey, 1);
        return { ...a, remaining: perDevice - used - 1 };
      }
      notes.push(`#${notes.length + 1} unusable reply: ${shapeOf(out)}`);
    } catch (e) {
      notes.push(`#${notes.length + 1} ${errText(e)}`);
    }
  }
  throw new CheckFail('ai-failed', `check: ${notes.join(' | ')}`.slice(0, 900));
}
