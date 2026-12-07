import type { Env } from './env';

/**
 * Workers AI prices (Dec 2026): Whisper large-v3-turbo 46.63 neurons per audio minute;
 * Gemma 4 26B 9 091 neurons per M input tokens and 27 273 per M output tokens (reasoning tokens count as output).
 */
export const STT_PER_MINUTE = 46.63;
const IN_PER_TOKEN = 9091 / 1e6;
const OUT_PER_TOKEN = 27273 / 1e6;
/** Output budget of one text attempt (`max_tokens` in speak.ts) and a generous input size. */
export const TEXT_MAX_OUT_TOKENS = 3000;
const TEXT_MAX_IN_TOKENS = 2000;

/** Worst case of one text attempt: reserved before the call, refunded to the real usage after it (SEC-07). */
export const NEURONS_TEXT_RESERVE = Math.ceil(
  TEXT_MAX_IN_TOKENS * IN_PER_TOKEN + TEXT_MAX_OUT_TOKENS * OUT_PER_TOKEN,
);
/** Neurons for Whisper on a recording of this length. */
export const sttNeurons = (seconds: number) => Math.ceil((STT_PER_MINUTE * seconds) / 60);
/** Real cost of a text call from its reported token usage. */
export const textNeurons = (promptTokens: number, completionTokens: number) =>
  Math.ceil(promptTokens * IN_PER_TOKEN + completionTokens * OUT_PER_TOKEN);

/** Headroom the gate demands before starting: longest Whisper (95 s) plus one worst-case text attempt. */
export const NEURONS_SPEAK = sttNeurons(95) + NEURONS_TEXT_RESERVE;

export const DAY_TTL = 48 * 3600;

/** Date in Europe/Berlin as YYYY-MM-DD (SCH-04.3). */
export function berlinDay(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Berlin',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

export async function sha256Hex(input: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const num = (v: string | undefined, d: number) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : d;
};

export interface Limits {
  perDevice: number;
  total: number;
  neuronCap: number;
}
export const limitsOf = (env: Env): Limits => ({
  perDevice: num(env.SPEAK_PER_DEVICE, 5),
  total: num(env.SPEAK_TOTAL, 40),
  neuronCap: num(env.NEURON_CAP, 9000),
});

export type Gate =
  | { ok: true; remaining: number; deviceKey: string; totalKey: string; neuronKey: string }
  | { ok: false; reason: 'device' | 'total' | 'budget' };

export async function count(env: Env, key: string): Promise<number> {
  return Number((await env.LIMITS.get(key)) ?? 0) || 0;
}

/** Checks all three limits before any AI call. Only counters are read. */
export async function gate(env: Env, deviceId: string, now = new Date()): Promise<Gate> {
  const l = limitsOf(env);
  const day = berlinDay(now);
  const deviceKey = `day:${day}:spk:${await sha256Hex(deviceId)}`;
  const totalKey = `day:${day}:spk-total`;
  const neuronKey = `day:${day}:neurons`;
  if ((await count(env, neuronKey)) + NEURONS_SPEAK > l.neuronCap)
    return { ok: false, reason: 'budget' };
  if ((await count(env, totalKey)) >= l.total) return { ok: false, reason: 'total' };
  const used = await count(env, deviceKey);
  if (used >= l.perDevice) return { ok: false, reason: 'device' };
  return { ok: true, remaining: l.perDevice - used - 1, deviceKey, totalKey, neuronKey };
}

export async function add(env: Env, key: string, n: number): Promise<void> {
  await env.LIMITS.put(key, String(Math.max(0, (await count(env, key)) + n)), {
    expirationTtl: DAY_TTL,
  });
}

/**
 * The neuron guard counts every model call, failed or not: otherwise silent or broken audio would
 * spend the shared quota without ever reaching the cap (SPA-04.3, audit SEC-07).
 */
export async function spend(env: Env, g: Extract<Gate, { ok: true }>, neurons: number) {
  await add(env, g.neuronKey, neurons);
}

/** Device and project counters: only after a successful analysis (SPA-04.2). */
export async function charge(env: Env, g: Extract<Gate, { ok: true }>): Promise<void> {
  await add(env, g.deviceKey, 1);
  await add(env, g.totalKey, 1);
}
