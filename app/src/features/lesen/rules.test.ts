import { describe, expect, it } from 'vitest';
import { checkLesen, type LesenSet, lesenSets, validateLesenShape } from '../../content/lesen';

const clone = (): LesenSet => structuredClone(lesenSets[0] as LesenSet);
const errors = (s: LesenSet) =>
  checkLesen(s)
    .filter((i) => i.level === 'error')
    .map((i) => i.message);

describe('Lesen content check (LH-02, LH-04)', () => {
  it('both real sets have no errors, and a warning that the German is unreviewed', () => {
    expect(lesenSets).toHaveLength(2);
    for (const s of lesenSets) {
      expect(errors(s)).toEqual([]);
      expect(checkLesen(s).some((i) => i.message.includes('reviewed: false'))).toBe(true);
      for (const t of s.teile)
        for (const i of t.items) {
          expect(i.explanation.de, i.id).toBeTruthy();
          expect(i.explanation.ru, i.id).toBeTruthy();
          expect(i.explanationReviewed).toEqual([]);
        }
    }
  });
  it('wrong number of items per part', () => {
    const s = clone();
    s.teile[0]?.items.pop();
    expect(errors(s).join()).toContain('заданий 4, нужно 5');
  });
  it('wrong correct value per type', () => {
    const s = clone();
    const item = s.teile[0]?.items[0];
    if (item) item.correct = 'd';
    expect(errors(s).join()).toContain('нужно a, b или c');
    const s2 = clone();
    const rf = s2.teile[3]?.items[0];
    if (rf) rf.correct = 'ja';
    expect(errors(s2).join()).toContain('richtig или falsch');
    const s3 = clone();
    const z = s3.teile[1]?.items[0];
    if (z) z.correct = 'z';
    expect(errors(s3).join()).toContain('нет такого объявления');
  });
  it('options, gaps, refs, ids and explanations', () => {
    const s = clone();
    const a = s.teile[0]?.items[0];
    if (a?.options) a.options = ['x', 'x', 'y'];
    expect(errors(s).join()).toContain('варианты повторяются');
    const s2 = clone();
    const g = s2.teile[4]?.items[0];
    if (g) g.gap = 99;
    expect(errors(s2).join()).toContain('нет пропуска {99}');
    const s3 = clone();
    const r = s3.teile[2]?.items[0];
    if (r) r.ref = 'Z';
    expect(errors(s3).join()).toContain('«ref»');
    const s4 = clone();
    const dup = s4.teile[0]?.items[1];
    if (dup) dup.id = s4.teile[0]?.items[0]?.id ?? '';
    expect(errors(s4).join()).toContain('повтор id');
    const s5 = clone();
    const e = s5.teile[0]?.items[0];
    if (e) e.explanation = {};
    expect(errors(s5).join()).toContain('нет объяснения');
  });
  it('shape check rejects a broken file', () => {
    expect(validateLesenShape(null)).not.toEqual([]);
    expect(validateLesenShape({ ...clone(), teile: [] }, 'x.json').join()).toContain('5 частей');
  });
});
