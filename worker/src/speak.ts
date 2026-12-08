import type { Env } from './env';
import {
  charge,
  gate,
  markIp,
  NEURONS_TEXT_RESERVE,
  spend,
  sttNeurons,
  TEXT_MAX_OUT_TOKENS,
  textNeurons,
} from './limits';
import {
  type Level,
  SPEAK_SCHEMA,
  type SpeakAnalysis,
  type SpeakTask,
  systemPrompt,
  userPrompt,
} from './prompt-speak';

export const MAX_AUDIO_BYTES = 1_500_000;
export const MIN_SECONDS = 15;
export const MAX_SECONDS = 95;
export const MIN_WORDS = 10;

export type SpeakError =
  | 'bad-request'
  | 'too-large'
  | 'too-short'
  | 'limit-device'
  | 'limit-total'
  | 'limit-ip'
  | 'limit-budget'
  | 'no-speech'
  | 'ai-failed';

export class SpeakFail extends Error {
  constructor(
    public code: SpeakError,
    /** where it failed and the platform's error text; never user content (SEC-09) */
    public detail?: string,
  ) {
    super(code);
  }
}

const errText = (e: unknown) => (e instanceof Error ? e.message : String(e)).slice(0, 300);

export interface SpeakMeta {
  deviceId: string;
  lang: string;
  durationSec: number;
  task: SpeakTask;
}

export interface SpeakResult {
  transcript: string;
  wordsPerMinute: number;
  analysis: SpeakAnalysis;
  remaining: number;
  caveats: string[];
  /** whether the text model reported token usage; a flag only, never content */
  usageReported: boolean;
}

export const wordCount = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

function toBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000)
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

const KEYS = ['task', 'vocabulary', 'correctness', 'fluency'] as const;

/** JSON out of a model reply: an object, a string, or a string with fences / chatter around the object. */
export function toObject(raw: unknown): Record<string, unknown> | null {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) return raw as Record<string, unknown>;
  if (Array.isArray(raw)) {
    // content as a list of parts: [{type:'text', text:'...'}]
    const text = raw
      .map((x) => (typeof x === 'string' ? x : ((x as { text?: string })?.text ?? '')))
      .join('');
    return toObject(text);
  }
  if (typeof raw !== 'string') return null;
  const tryParse = (t: string) => {
    try {
      const v = JSON.parse(t);
      return v && typeof v === 'object' && !Array.isArray(v)
        ? (v as Record<string, unknown>)
        : null;
    } catch {
      return null;
    }
  };
  const t = raw.replace(/```(?:json)?/gi, '').trim();
  const whole = tryParse(t);
  if (whole) return whole;
  const i = t.indexOf('{');
  const j = t.lastIndexOf('}');
  return i >= 0 && j > i ? tryParse(t.slice(i, j + 1)) : null;
}

export const str = (v: unknown) => (typeof v === 'string' ? v : v == null ? '' : String(v));

export function status(v: unknown): 'yes' | 'partly' | 'no' | null {
  const t = str(v).toLowerCase().trim();
  if (['yes', 'ja', 'да', 'true', 'covered', 'ok'].includes(t)) return 'yes';
  if (/^(part|teil|частично)/.test(t)) return 'partly';
  if (['no', 'nein', 'нет', 'false', 'missing'].includes(t)) return 'no';
  return null;
}

export function level(v: unknown): Level | null {
  const t = str(v)
    .toLowerCase()
    .replace(/[\s_-]/g, '');
  if (/^(b1|b2|c1|c2)/.test(t)) return 'b1';
  if (/^a2/.test(t)) return 'a2';
  if (/^(belowa2|untera2|<a2|a1|a0)/.test(t)) return 'below-a2';
  return null;
}

/** Tolerant reading of the model reply (names, case, fences); returns null only when it is not usable. */
export function parseAnalysis(raw: unknown, pointIds: string[]): SpeakAnalysis | null {
  const o = toObject(raw);
  if (!o) return null;
  const crit = (o.criteria ?? o.criterias ?? {}) as Record<string, unknown>;
  const criteria = {} as SpeakAnalysis['criteria'];
  for (const k of KEYS) {
    const c = (crit[k] ?? crit[k.toLowerCase()]) as { level?: unknown; note?: unknown } | undefined;
    const lv = level(c?.level);
    if (!lv) return null;
    criteria[k] = { level: lv, note: str(c?.note) };
  }
  const given = Array.isArray(o.points) ? (o.points as Record<string, unknown>[]) : [];
  const points = pointIds.map((id, i) => {
    const p =
      given.find((x) => str(x?.id).trim().toLowerCase() === id.toLowerCase()) ??
      (given.length === pointIds.length ? given[i] : undefined);
    return { id, status: status(p?.status) ?? 'no', note: str(p?.note) };
  });
  const errors = (Array.isArray(o.errors) ? (o.errors as Record<string, unknown>[]) : [])
    .filter((e) => e && typeof e.fragment === 'string' && typeof e.correction === 'string')
    .slice(0, 5)
    .map((e) => ({
      fragment: str(e.fragment),
      correction: str(e.correction),
      explanation: str(e.explanation),
    }));
  const missing = points.filter((p) => p.status === 'no').length;
  // Rule from the spec, enforced in code as well as in the prompt (SPA-03).
  if (missing >= 2) criteria.task = { ...criteria.task, level: 'below-a2' };
  else if (missing === 1 && criteria.task.level === 'b1')
    criteria.task = { ...criteria.task, level: 'a2' };
  return { points, criteria, errors, tip: str(o.tip) };
}

/** What the reply looks like, never its text: keys, finish reason, lengths (for the `detail` field). */
export function shapeOf(r: unknown): string {
  const o = r as Record<string, unknown> | null;
  if (!o || typeof o !== 'object') return `type=${typeof r}`;
  const ch = (o.choices as Record<string, unknown>[] | undefined)?.[0];
  const msg = (ch?.message ?? {}) as Record<string, unknown>;
  const len = (v: unknown) =>
    typeof v === 'string'
      ? `str${v.length}`
      : v == null
        ? 'null'
        : Array.isArray(v)
          ? `arr${v.length}`
          : typeof v;
  const usage = o.usage as Record<string, unknown> | undefined;
  return [
    `keys=${Object.keys(o).join(',')}`,
    ch && `choice=${Object.keys(ch).join(',')}`,
    ch && `finish=${str(ch.finish_reason)}`,
    ch && `msg=${Object.keys(msg).join(',')}`,
    ch && `content=${len(msg.content)}`,
    ch && `reasoning=${len(msg.reasoning_content ?? msg.reasoning)}`,
    !ch && `response=${len(o.response)}`,
    usage && `out=${str(usage.completion_tokens)}`,
  ]
    .filter(Boolean)
    .join(' ');
}

/** Text of a model reply: Workers AI returns `{response}` for older models and OpenAI-style `choices` for newer ones. */
export function reply(r: unknown): unknown {
  const o = r as {
    response?: unknown;
    result?: unknown;
    choices?: { message?: { content?: unknown } }[];
  } | null;
  return o?.choices?.[0]?.message?.content ?? o?.response ?? o?.result ?? r;
}

/** Ways to ask for JSON, tried in turn: OpenAI-style schema, bare schema, plain prompt (the prompt always asks for JSON). */
const FORMATS: Record<string, unknown>[] = [
  {
    response_format: { type: 'json_schema', json_schema: { name: 'speak', schema: SPEAK_SCHEMA } },
  },
  { response_format: { type: 'json_schema', json_schema: SPEAK_SCHEMA } },
  {},
];

async function analyse(
  env: Env,
  lang: string,
  task: SpeakTask,
  transcript: string,
  /** reserve the worst case before the call, refund the difference to the real usage after it */
  budget: { reserve: () => Promise<void>; settle: (usage: unknown) => Promise<void> },
) {
  const ids = task.points.map((p) => p.id);
  const notes: string[] = [];
  for (const format of FORMATS) {
    await budget.reserve();
    try {
      const out = await env.AI.run(env.TEXT_MODEL ?? '@cf/mistralai/mistral-small-3.1-24b-instruct', {
        messages: [
          { role: 'system', content: systemPrompt(lang) },
          { role: 'user', content: userPrompt(task, transcript) },
        ],
        ...format,
        max_tokens: TEXT_MAX_OUT_TOKENS,
      });
      await budget.settle((out as { usage?: unknown } | null)?.usage);
      const a = parseAnalysis(reply(out), ids);
      if (a) return a;
      notes.push(`#${notes.length + 1} unusable reply: ${shapeOf(out)}`);
    } catch (e) {
      notes.push(`#${notes.length + 1} ${errText(e)}`);
    }
  }
  throw new SpeakFail('ai-failed', `analysis: ${notes.join(' | ')}`.slice(0, 900));
}

const MAX_POINTS = 8;
const MAX_TEXT = 200;
const shortStr = (v: unknown, max: number) =>
  typeof v === 'string' && v.length > 0 && v.length <= max;

/** The task comes from the client and goes into the prompt: keep it small and well-formed (audit SEC-07). */
export function validTask(t: unknown): t is SpeakTask {
  const o = t as Partial<SpeakTask> | null;
  if (!o || typeof o !== 'object' || (o.teil !== 1 && o.teil !== 2)) return false;
  if (!Array.isArray(o.points) || o.points.length === 0 || o.points.length > MAX_POINTS)
    return false;
  if (o.topic !== undefined && !shortStr(o.topic, MAX_TEXT)) return false;
  return o.points.every((p) => p && shortStr(p.id, 32) && shortStr(p.text, MAX_TEXT));
}

/** The whole /speak flow. Audio lives only in this function's memory (SEC-09.1). */
export async function speak(
  env: Env,
  audio: ArrayBuffer,
  meta: SpeakMeta,
  ip: string | null = null,
): Promise<SpeakResult> {
  if (!meta || !shortStr(meta.deviceId, 64) || !validTask(meta.task))
    throw new SpeakFail('bad-request');
  if (audio.byteLength > MAX_AUDIO_BYTES) throw new SpeakFail('too-large');
  if (audio.byteLength === 0) throw new SpeakFail('bad-request');
  if (!(meta.durationSec >= MIN_SECONDS)) throw new SpeakFail('too-short');
  const duration = Math.min(meta.durationSec, MAX_SECONDS);

  const g = await gate(env, meta.deviceId, ip);
  if (!g.ok)
    throw new SpeakFail(
      g.reason === 'device'
        ? 'limit-device'
        : g.reason === 'total'
          ? 'limit-total'
          : g.reason === 'ip'
            ? 'limit-ip'
            : 'limit-budget',
    );

  let transcript = '';
  await markIp(env, g);
  await spend(env, g, sttNeurons(duration));
  try {
    const stt = (await env.AI.run(env.SPEECH_MODEL ?? '@cf/openai/whisper-large-v3-turbo', {
      audio: toBase64(audio),
      language: 'de',
    })) as { text?: string };
    transcript = (stt.text ?? '').trim();
  } catch (e) {
    throw new SpeakFail('ai-failed', `speech: ${errText(e)}`);
  }
  if (wordCount(transcript) < MIN_WORDS) throw new SpeakFail('no-speech');

  let usageReported = false;
  const analysis = await analyse(env, meta.lang, meta.task, transcript, {
    reserve: () => spend(env, g, NEURONS_TEXT_RESERVE),
    settle: async (usage) => {
      const u = usage as { prompt_tokens?: number; completion_tokens?: number } | undefined;
      if (typeof u?.prompt_tokens !== 'number' || typeof u?.completion_tokens !== 'number') return;
      usageReported = true;
      const real = textNeurons(u.prompt_tokens, u.completion_tokens);
      if (real < NEURONS_TEXT_RESERVE) await spend(env, g, real - NEURONS_TEXT_RESERVE);
    },
  });
  await charge(env, g);
  return {
    transcript,
    wordsPerMinute: Math.round((wordCount(transcript) / duration) * 60),
    analysis,
    remaining: g.remaining,
    caveats: ['no-pronunciation', 'transcript-cleaned'],
    usageReported,
  };
}
