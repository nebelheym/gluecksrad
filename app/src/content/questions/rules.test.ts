import { describe, expect, it } from 'vitest';
import { checkAll, checkSet, lock, questionSets, validateShape } from './index';
import type { FrozenLock, Question, QuestionSet } from './types';

const q = (i: number, over: Partial<Question> = {}): Question => ({
  id: `t-${String(i).padStart(2, '0')}`,
  text: `Frage ${i}?`,
  answers: ['a', 'b', 'c', 'd'],
  correct: ((i % 4) + 1) as 1 | 2 | 3 | 4,
  timeLimit: 20,
  topic: `Thema ${Math.floor(i / 2)}`,
  explanation: { de: 'Weil.', ru: 'Потому что.' },
  explanationReviewed: [],
  reviewed: true,
  ...over,
});
const set = (over: Partial<QuestionSet> = {}, n = 8): QuestionSet => ({
  id: 't',
  number: 9,
  level: 'A2',
  version: 1,
  title: 'T',
  description: 'D',
  blooketMode: 'Gold Quest',
  source: 'S',
  frozen: null,
  questions: Array.from({ length: n }, (_, i) => q(i)),
  ...over,
});
const withQ = (i: number, over: Partial<Question>) => {
  const s = set();
  s.questions[i] = q(i, over);
  return s;
};
const errors = (s: QuestionSet, l?: FrozenLock) =>
  checkSet(s, l)
    .filter((x) => x.level === 'error')
    .map((x) => x.message);
const warnings = (s: QuestionSet) =>
  checkSet(s)
    .filter((x) => x.level === 'warning')
    .map((x) => x.message);

describe('QST-02 errors', () => {
  it('clean artificial set has no errors or warnings', () => {
    expect(checkSet(set())).toEqual([]);
  });
  it('text longer than 80 characters', () => {
    expect(errors(withQ(2, { text: 'x'.repeat(81) }))).toEqual([
      'A2 #9, вопрос 3: текст 81 символов (максимум 80)',
    ]);
  });
  it('empty and duplicate answers', () => {
    expect(errors(withQ(0, { answers: ['a', '', 'c', 'd'] })).join()).toContain('вариант 2 пустой');
    expect(errors(withQ(0, { answers: ['a', 'a', 'c', 'd'] })).join()).toContain('повторяющиеся');
  });
  it('case-only differences are not duplicates', () => {
    expect(errors(withQ(0, { answers: ['ihr', 'Ihr', 'c', 'd'] }))).toEqual([]);
  });
  it('wrong number of answers (shape and rule)', () => {
    const bad = { ...set(), questions: [{ ...q(0), answers: ['a', 'b', 'c'] }] };
    expect(validateShape(bad, 'x.json').join()).toContain('нужно ровно 4 строки');
    expect(errors(withQ(0, { answers: ['a', 'b', 'c'] as never })).join()).toContain(
      'нужно ровно 4',
    );
  });
  it('correct outside 1-4', () => {
    expect(errors(withQ(1, { correct: 5 as never })).join()).toContain('correct = 5');
  });
  it('timeLimit outside range', () => {
    expect(errors(withQ(1, { timeLimit: 2 })).join()).toContain('вне диапазона 5–300');
    expect(errors(withQ(1, { timeLimit: 301 })).join()).toContain('вне диапазона');
  });
  it('no explanation in any language', () => {
    expect(errors(withQ(1, { explanation: {} })).join()).toContain('нет объяснения ни на одном');
  });
  it('duplicate question id', () => {
    expect(errors(withQ(1, { id: 't-00' })).join()).toContain('повтор id «t-00»');
  });
  it('duplicate set id and version', () => {
    const r = checkAll([set(), set()]).filter((i) => i.level === 'error');
    expect(r.map((i) => i.message).join()).toContain('повтор id набора');
  });
});

describe('QST-02 warnings', () => {
  it('uneven correct answers', () => {
    const s = set({}, 16);
    s.questions.forEach((x) => {
      x.correct = 1;
    });
    expect(warnings(s).join()).toContain('правильный ответ №1 у 16 вопросов из 16');
  });
  it('long answer', () => {
    expect(warnings(withQ(0, { answers: ['x'.repeat(31), 'b', 'c', 'd'] })).join()).toContain(
      'длиннее 30',
    );
  });
  it('reviewed: false', () => {
    expect(warnings(withQ(0, { reviewed: false })).join()).toContain(
      '1 из 8 вопросов с reviewed: false',
    );
  });
  it('missing German or Russian explanation', () => {
    expect(warnings(withQ(0, { explanation: { ru: 'x' } })).join()).toContain(
      'нет объяснения на немецком',
    );
    expect(warnings(withQ(0, { explanation: { de: 'x' } })).join()).toContain(
      'нет объяснения на русском',
    );
  });
  it('more than 3 questions in a row on one topic', () => {
    const s = set();
    for (let i = 0; i < 4; i++) s.questions[i] = q(i, { topic: 'Gleich' });
    expect(warnings(s).join()).toContain('больше 3 вопросов подряд по теме «Gleich»');
  });
});

describe('QST-06 freeze', () => {
  const frozen = () => set({ frozen: '2026-12-04' });
  const fp = (s: QuestionSet): FrozenLock => ({
    sets: { [s.id]: s.questions.map((x) => [x.id, x.correct]) },
  });
  it('passes when unchanged, typo fix allowed', () => {
    const s = frozen();
    const l = fp(s);
    s.questions[0] = q(0, { text: 'Korrigiert?' });
    expect(errors(s, l)).toEqual([]);
  });
  it('inserted question fails', () => {
    const s = frozen();
    const l = fp(s);
    s.questions.splice(2, 0, q(99));
    expect(errors(s, l).join()).toContain('число вопросов изменилось');
  });
  it('reordered or changed correct fails', () => {
    const s = frozen();
    const l = fp(s);
    s.questions.reverse();
    expect(errors(s, l).join()).toContain('порядок изменился');
    const s2 = frozen();
    s2.questions[3] = q(3, { correct: 1 });
    expect(errors(s2, l).join()).toContain('правильный ответ изменился');
  });
  it('frozen set without fingerprint fails', () => {
    expect(errors(frozen(), { sets: {} }).join()).toContain('нет отпечатка');
  });
});

describe('QST-01 shape', () => {
  it('rejects a non-object and missing fields', () => {
    expect(validateShape(null)).not.toEqual([]);
    expect(validateShape({ ...set(), level: 'C1' }, 'x.json').join()).toContain('«level»');
  });
});

describe('real sets', () => {
  it('A2 sets, 30 questions each, no errors', () => {
    expect(questionSets.map((s) => s.id).slice(0, 4)).toEqual(['a2-01', 'a2-02', 'a2-03', 'a2-04']);
    for (const s of questionSets) expect(s.questions).toHaveLength(30);
    expect(checkAll(questionSets, lock).filter((i) => i.level === 'error')).toEqual([]);
  });
  it('every question has German and Russian explanations; only reviewed warnings or style left', () => {
    for (const s of questionSets)
      for (const x of s.questions) {
        expect(x.explanation.de, x.id).toBeTruthy();
        expect(x.explanation.ru, x.id).toBeTruthy();
        expect(x.explanationReviewed, x.id).not.toContain('de');
      }
  });
});
