export const GROUP_CODE = /^[A-Z0-9]{6}$/;
export const TEACHER_CODE = /^[A-Z0-9]{20}$/;
export const SECRET = /^[0-9a-f]{64}$/;
/** Letters, digits, space and _ . - only: a nick is plain text and never HTML (TPR threat T10). */
const NICK = /^[\p{L}\p{N} _.-]{1,20}$/u;
const TOPIC_ID = /^[A-Za-z0-9._:-]{1,64}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

export const MAX_TOPICS = 200;

export function cleanNick(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const s = v.normalize('NFC').trim().replace(/ {2,}/g, ' ');
  return NICK.test(s) ? s : null;
}

export const nickKey = (nick: string) => nick.toLocaleLowerCase('en-US');

export interface TopicIn {
  topicId: string;
  attempts: number;
  best: number;
  last: number;
  lastAt: string;
}

const int = (v: unknown, min: number, max: number): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;

/** Fixed schema: anything else (extra fields, wrong types) is dropped or rejected (TPR-03.2). */
export function cleanTopics(v: unknown): TopicIn[] | null {
  if (!Array.isArray(v) || v.length > MAX_TOPICS) return null;
  const out: TopicIn[] = [];
  const seen = new Set<string>();
  for (const t of v) {
    if (typeof t !== 'object' || t === null) return null;
    const { topicId, attempts, best, last, lastAt } = t as Record<string, unknown>;
    if (typeof topicId !== 'string' || !TOPIC_ID.test(topicId)) return null;
    if (!int(attempts, 0, 100000) || !int(best, 0, 100) || !int(last, 0, 100)) return null;
    if (typeof lastAt !== 'string' || !DAY.test(lastAt)) return null;
    if (seen.has(topicId)) return null;
    seen.add(topicId);
    out.push({ topicId, attempts, best, last, lastAt });
  }
  return out;
}
