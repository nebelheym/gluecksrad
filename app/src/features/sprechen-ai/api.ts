/** Client side of the Sprechen AI check (SPA-01..05, SEC-09). The audio never leaves memory except in the request. */

export const WORKER_URL = 'https://flinki-ai.flinki.workers.dev';
export const MIN_SECONDS = 15;
export const MAX_SECONDS = 90;

const DEVICE_KEY = 'startklar_ai_device_v1';
const CONSENT_KEY = 'startklar_ai_consent_sprechen_v1';
const HISTORY_KEY = 'startklar_sprechen_ai_history_v1';
/** Raise when the consent text changes: everybody is asked again (SPA-02.2). */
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
    // storage unavailable: the choice is simply not remembered
  }
}

/** Random ID, says nothing about the person; the server only keeps its hash (SCH-04.2). */
export function aiDeviceId(): string {
  let id = read(DEVICE_KEY);
  if (!id) {
    id = crypto.randomUUID();
    write(DEVICE_KEY, id);
  }
  return id;
}

export const consent = {
  given(): boolean {
    try {
      return (
        (JSON.parse(read(CONSENT_KEY) ?? 'null') as { v?: number } | null)?.v === CONSENT_VERSION
      );
    } catch {
      return false;
    }
  },
  give() {
    write(CONSENT_KEY, JSON.stringify({ v: CONSENT_VERSION, at: new Date().toISOString() }));
  },
  reset() {
    write(CONSENT_KEY, null);
  },
};

export type Level = 'below-a2' | 'a2' | 'b1';
export interface Analysis {
  points: { id: string; status: 'yes' | 'partly' | 'no'; note: string }[];
  criteria: Record<
    'task' | 'vocabulary' | 'correctness' | 'fluency',
    { level: Level; note: string }
  >;
  errors: { fragment: string; correction: string; explanation: string }[];
  tip: string;
}
export interface SpeakResult {
  transcript: string;
  wordsPerMinute: number;
  analysis: Analysis;
  remaining: number;
  caveats: string[];
}
export interface SpeakTask {
  teil: 1 | 2;
  points: { id: string; text: string }[];
  topic?: string;
}

export type ApiErrorCode =
  | 'offline'
  | 'bad-request'
  | 'too-large'
  | 'too-short'
  | 'limit-device'
  | 'limit-total'
  | 'limit-ip'
  | 'limit-budget'
  | 'no-speech'
  | 'ai-failed'
  | 'rate';

export class ApiError extends Error {
  constructor(
    public code: ApiErrorCode,
    /** technical hint from the server (stage and platform error), shown small for bug reports */
    public detail?: string,
  ) {
    super(code);
  }
}

const KNOWN: ApiErrorCode[] = [
  'bad-request',
  'too-large',
  'too-short',
  'limit-device',
  'limit-total',
  'limit-ip',
  'limit-budget',
  'no-speech',
  'ai-failed',
  'rate',
];

/** Sends the recording. Nothing is stored on the device (SEC-09.1). */
export async function submitSpeech(
  audio: Blob,
  durationSec: number,
  lang: string,
  task: SpeakTask,
  fetcher: typeof fetch = fetch,
): Promise<SpeakResult> {
  if (!consent.given()) throw new ApiError('bad-request'); // never send without consent (SPA-02.4)
  const form = new FormData();
  form.set('audio', audio, 'answer');
  form.set('meta', JSON.stringify({ deviceId: aiDeviceId(), lang, durationSec, task }));
  let res: Response;
  try {
    res = await fetcher(`${WORKER_URL}/speak`, { method: 'POST', body: form });
  } catch {
    throw new ApiError('offline');
  }
  if (res.ok) return (await res.json()) as SpeakResult;
  let code: string | undefined;
  let detail: string | undefined;
  try {
    const body = (await res.json()) as { error?: string; detail?: string };
    code = body.error;
    detail = body.detail;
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
  teil: 1 | 2;
  title: string;
  result: SpeakResult;
}

/** Last results, on this device only (never the audio). */
export const history = {
  list(): HistoryEntry[] {
    try {
      const v = JSON.parse(read(HISTORY_KEY) ?? '[]');
      return Array.isArray(v) ? (v as HistoryEntry[]) : [];
    } catch {
      return [];
    }
  },
  add(e: HistoryEntry) {
    write(HISTORY_KEY, JSON.stringify([e, ...history.list()].slice(0, 10)));
  },
};

/** Wraps German text for Arabic UI so that it keeps its direction (U+2068 … U+2069, as in QST-05). */
export const isolate = (s: string) => `⁨${s}⁩`;
