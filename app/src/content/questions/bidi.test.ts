import { describe, expect, it } from 'vitest';
import { questionSets } from './index.ts';
import { EXPLANATION_LANGS } from './types.ts';

const FSI = '⁨';
const PDI = '⁩';

describe('explanations (QST-05)', () => {
  const all = questionSets.flatMap((s) => s.questions);

  it('every question has an explanation in all six languages', () => {
    for (const q of all)
      for (const l of EXPLANATION_LANGS) expect(q.explanation[l], `${q.id} ${l}`).toBeTruthy();
  });

  it('AI translations are not marked as reviewed (U4)', () => {
    for (const q of all)
      for (const l of ['en', 'tr', 'ar', 'es'] as const)
        expect(q.explanationReviewed, q.id).not.toContain(l);
  });

  // QST-05.4: in Arabic, German fragments such as "in + das = ins" are wrapped in
  // FSI…PDI so neutral characters (+ = ? … ,) do not get reordered right-to-left.
  it('German inside Arabic explanations is bidi-isolated', () => {
    for (const q of all) {
      const ar = q.explanation.ar ?? '';
      let depth = 0;
      let outside = '';
      for (const ch of ar) {
        if (ch === FSI) depth++;
        else if (ch === PDI) depth--;
        else if (depth === 0) outside += ch;
        expect(depth, q.id).toBeGreaterThanOrEqual(0);
      }
      expect(depth, q.id).toBe(0);
      expect(outside, `${q.id}: Latin text outside an isolate`).not.toMatch(/[A-Za-zÄÖÜäöüß]/);
    }
  });
});
