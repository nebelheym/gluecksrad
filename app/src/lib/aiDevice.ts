const DEVICE_KEY = 'startklar_ai_device_v1';

/** Random ID for the AI checks' daily limit; says nothing about the person, the server keeps only its hash (SCH-04.2). */
export function aiDeviceId(): string {
  let id: string | null = null;
  try {
    id = localStorage.getItem(DEVICE_KEY);
  } catch {
    // storage unavailable
  }
  if (!id) {
    id = crypto.randomUUID();
    try {
      localStorage.setItem(DEVICE_KEY, id);
    } catch {
      // not remembered: a new id next time
    }
  }
  return id;
}

/** Address of the shared AI Worker (SPA, SCH). */
export const AI_WORKER_URL = 'https://flinki-ai.flinki.workers.dev';
