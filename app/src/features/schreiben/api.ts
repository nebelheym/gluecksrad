/** Client side of the Schreiben AI check (SCH-02..05). The letter leaves the device only in the request. */
import type { SchreibenAufgabe } from '../../content/schreiben';
import { AI_WORKER_URL, aiDeviceId } from '../../lib/aiDevice';

export const MIN_WORDS = 15;
export const MAX_CHARS = 2000;

const CONSENT_KEY = 'startklar_ai_consent_schreiben_v1';
const DRAFTS_KEY = 'startklar_schreiben_drafts_v1';
const HISTORY_KEY = 'startklar_schreiben_history_v1';
export const CONSENT_VERSION = 1;

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // storage unavailable: not remembered
  }
}
function readJson<T>(key: string, fallback: T): T {
  try {
    return (JSON.parse(read(key) ?? 'null') as T) ?? fallback;
  } catch {
    return fallback;
  }
}

export const consent = {
  given: () => readJson<{ v?: number } | null>(CONSENT_KEY, null)?.v === CONSENT_VERSION,
  give: () =>
    write(CONSENT_KEY, JSON.stringify({ v: CONSENT_VERSION, at: new Date().toISOString() })),
  reset: () => write(CONSENT_KEY, null),
};

/** SCH-02.4: the draft of each task, on this device only. */
export const drafts = {
  get: (id: string) => readJson<Record<string, string>>(DRAFTS_KEY, {})[id] ?? '',
  set(id: string, text: string) {
    const all = readJson<Record<string, string>>(DRAFTS_KEY, {});
    if (text) all[id] = text;
    else delete all[id];
    write(DRAFTS_KEY, JSON.stringify(all));
  },
};

export const wordCount = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

export type Level = 'below-a2' | 'a2' | 'b1';
export type CriterionKey = 'aufgabenerfuellung' | 'kommunikation' | 'korrektheit' | 'wortschatz';
export const CRITERIA: CriterionKey[] = [
  'aufgabenerfuellung',
  'kommunikation',
  'korrektheit',
  'wortschatz',
];
export interface CheckResult {
  leitpunkte: { point: string; status: 'yes' | 'partly' | 'no'; comment: string }[];
  criteria: Record<CriterionKey, { level: Level; comment: string }>;
  errors: { original: string; correction: string; explanation: string }[];
  tip: string;
  overall: Level;
  remaining: number;
}

export type ApiErrorCode =
  | 'offline'
  | 'bad-request'
  | 'too-long'
  | 'too-short'
  | 'limit-device'
  | 'limit-total'
  | 'limit-budget'
  | 'limit-ip'
  | 'ai-failed'
  | 'rate';
const KNOWN: ApiErrorCode[] = [
  'bad-request',
  'too-long',
  'too-short',
  'limit-device',
  'limit-total',
  'limit-budget',
  'limit-ip',
  'ai-failed',
  'rate',
];

export class ApiError extends Error {
  constructor(
    public code: ApiErrorCode,
    public detail?: string,
  ) {
    super(code);
  }
}

/** SCH-03.1: sends only the task, the letter, the UI language and the random device ID. */
export async function checkLetter(
  a: SchreibenAufgabe,
  text: string,
  lang: string,
  fetcher: typeof fetch = fetch,
): Promise<CheckResult> {
  if (!consent.given()) throw new ApiError('bad-request');
  if (text.length > MAX_CHARS) throw new ApiError('too-long');
  if (wordCount(text) < MIN_WORDS) throw new ApiError('too-short');
  const body = {
    deviceId: aiDeviceId(),
    lang,
    task: {
      register: a.register,
      recipient: a.recipient,
      situation: a.situation,
      leitpunkte: a.leitpunkte,
    },
    text,
  };
  let res: Response;
  try {
    res = await fetcher(`${AI_WORKER_URL}/check`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    throw new ApiError('offline');
  }
  if (res.ok) return (await res.json()) as CheckResult;
  let code: string | undefined;
  let detail: string | undefined;
  try {
    const b = (await res.json()) as { error?: string; detail?: string };
    code = b.error;
    detail = b.detail;
  } catch {
    // not JSON
  }
  throw new ApiError(
    KNOWN.includes(code as ApiErrorCode) ? (code as ApiErrorCode) : 'ai-failed',
    detail ?? `HTTP ${res.status}`,
  );
}

export interface HistoryEntry {
  at: string;
  taskId: string;
  title: string;
  text: string;
  result: CheckResult;
}

/** SCH-03.5: last checks with the letter, on this device only. */
export const history = {
  list: (): HistoryEntry[] => {
    const v = readJson<unknown>(HISTORY_KEY, []);
    return Array.isArray(v) ? (v as HistoryEntry[]) : [];
  },
  add: (e: HistoryEntry) => write(HISTORY_KEY, JSON.stringify([e, ...history.list()].slice(0, 20))),
};

/** German text inside Arabic UI keeps its direction (U+2068 … U+2069, as in QST-05). */
export const isolate = (s: string) => `⁨${s}⁩`;
