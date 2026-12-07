/**
 * LSN-04: checking typed answers without AI — the author's list of accepted answers plus normalisation.
 * Pure functions, no browser APIs.
 */

export type Verdict = 'right' | 'spelling' | 'wrong';

/** LSN-04.1: spaces, quotes, space before punctuation, final . ! ? */
export function normalize(s: string): string {
  return s
    .normalize('NFC')
    .replace(/[“”„«»″]/g, '"')
    .replace(/[‘’‚′`´]/g, "'")
    .replace(/\s+/g, ' ')
    .replace(/ ([,.!?;:])/g, '$1')
    .trim()
    .replace(/[.!?]+$/, '')
    .trim();
}

/** LSN-04.3: also ignore case, ä/ae, ö/oe, ü/ue, ß/ss and commas. */
export function loose(s: string): string {
  return normalize(s)
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/,/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** LSN-04.2–4 for one typed answer against its accepted answers. */
export function checkText(given: string, accepted: readonly string[]): Verdict {
  const n = normalize(given);
  if (!n) return 'wrong';
  if (accepted.some((a) => normalize(a) === n)) return 'right';
  const l = loose(given);
  if (accepted.some((a) => loose(a) === l)) return 'spelling';
  return 'wrong';
}

/** Several gaps: the item is right only if every gap is; spelling if any gap needed a hint. */
export function checkGaps(given: readonly string[], accepted: readonly string[][]): Verdict[] {
  return accepted.map((acc, i) => checkText(given[i] ?? '', acc));
}

export function overall(verdicts: readonly Verdict[]): Verdict {
  if (verdicts.some((v) => v === 'wrong')) return 'wrong';
  if (verdicts.some((v) => v === 'spelling')) return 'spelling';
  return 'right';
}

export const isCorrect = (v: Verdict) => v !== 'wrong';

/** Joins gap answers for the attempt log (LSN-02.6). */
export const joinAnswer = (parts: readonly string[]) => parts.join(' | ');
