import type { Env } from './env';
import { charge, gate, NEURONS_STT, NEURONS_TEXT, spend } from './limits';
import {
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
}

export const wordCount = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

function toBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000)
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

const LEVELS = ['below-a2', 'a2', 'b1'];
const KEYS = ['task', 'vocabulary', 'correctness', 'fluency'] as const;

/** Hand-written check of the model reply against SPEAK_SCHEMA; returns null when it does not fit. */
export function parseAnalysis(raw: unknown, pointIds: string[]): SpeakAnalysis | null {
  let v = raw;
  if (typeof v === 'string') {
    try {
      v = JSON.parse(v.replace(/^```(?:json)?|```$/g, '').trim());
    } catch {
      return null;
    }
  }
  const o = v as Partial<SpeakAnalysis> | null;
  if (!o || typeof o !== 'object' || !Array.isArray(o.points) || !Array.isArray(o.errors))
    return null;
  if (typeof o.tip !== 'string' || !o.criteria) return null;
  for (const k of KEYS) {
    const c = o.criteria[k];
    if (!c || !LEVELS.includes(c.level) || typeof c.note !== 'string') return null;
  }
  for (const id of pointIds) {
    const p = o.points.find((x) => x.id === id);
    if (!p || !['yes', 'partly', 'no'].includes(p.status)) return null;
  }
  const errors = o.errors
    .filter((e) => e && typeof e.fragment === 'string' && typeof e.correction === 'string')
    .slice(0, 5)
    .map((e) => ({
      fragment: e.fragment,
      correction: e.correction,
      explanation: String(e.explanation ?? ''),
    }));
  const missing = o.points.filter((p) => p.status === 'no').length;
  const criteria = { ...o.criteria } as SpeakAnalysis['criteria'];
  // Rule from the spec, enforced in code as well as in the prompt (SPA-03).
  if (missing >= 2) criteria.task = { ...criteria.task, level: 'below-a2' };
  else if (missing === 1 && criteria.task.level === 'b1')
    criteria.task = { ...criteria.task, level: 'a2' };
  return { points: o.points, criteria, errors, tip: o.tip };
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
  onAttempt: () => Promise<void>,
) {
  const ids = task.points.map((p) => p.id);
  let last = 'reply does not match the schema';
  for (const format of FORMATS) {
    await onAttempt();
    try {
      const out = await env.AI.run(env.TEXT_MODEL ?? '@cf/google/gemma-4-26b-a4b-it', {
        messages: [
          { role: 'system', content: systemPrompt(lang) },
          { role: 'user', content: userPrompt(task, transcript) },
        ],
        ...format,
        max_tokens: 1200,
      });
      const a = parseAnalysis(reply(out), ids);
      if (a) return a;
    } catch (e) {
      last = errText(e);
    }
  }
  throw new SpeakFail('ai-failed', `analysis: ${last}`);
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
export async function speak(env: Env, audio: ArrayBuffer, meta: SpeakMeta): Promise<SpeakResult> {
  if (!meta || !shortStr(meta.deviceId, 64) || !validTask(meta.task))
    throw new SpeakFail('bad-request');
  if (audio.byteLength > MAX_AUDIO_BYTES) throw new SpeakFail('too-large');
  if (audio.byteLength === 0) throw new SpeakFail('bad-request');
  if (!(meta.durationSec >= MIN_SECONDS)) throw new SpeakFail('too-short');
  const duration = Math.min(meta.durationSec, MAX_SECONDS);

  const g = await gate(env, meta.deviceId);
  if (!g.ok)
    throw new SpeakFail(
      g.reason === 'device'
        ? 'limit-device'
        : g.reason === 'total'
          ? 'limit-total'
          : 'limit-budget',
    );

  let transcript = '';
  await spend(env, g, NEURONS_STT);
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

  const analysis = await analyse(env, meta.lang, meta.task, transcript, () =>
    spend(env, g, NEURONS_TEXT),
  );
  await charge(env, g);
  return {
    transcript,
    wordsPerMinute: Math.round((wordCount(transcript) / duration) * 60),
    analysis,
    remaining: g.remaining,
    caveats: ['no-pronunciation', 'transcript-cleaned'],
  };
}
