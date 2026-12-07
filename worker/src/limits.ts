import type { Env } from './env';

/** Estimated neurons per call, shared free quota is 10 000/day (SPA-04.3). */
export const NEURONS_SPEAK = 100;
/** Whisper part of NEURONS_SPEAK: spent whenever Whisper runs, even if nothing useful came out. */
export const NEURONS_STT = 70;
/** One text-model attempt (a schema retry is a second attempt). */
export const NEURONS_TEXT = 30;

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

async function count(env: Env, key: string): Promise<number> {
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

async function add(env: Env, key: string, n: number): Promise<void> {
  await env.LIMITS.put(key, String((await count(env, key)) + n), { expirationTtl: DAY_TTL });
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
