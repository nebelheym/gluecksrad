import { describe, expect, it } from 'vitest';
import { assemble, type Brief, type Candidate, formProblems, isolateGerman } from './pipeline.ts';

const candidate = (i: number, topic: string): Candidate => ({
  key: `q${i}`,
  topic,
  text: `Satz ${i} ___.`,
  answers: ['a', 'b', 'c', 'richtig'],
  correct: 4,
  explanation: { de: 'x', en: 'x', ru: 'да', tr: 'x', ar: 'مع sein فقط', es: 'x' },
  problems: [],
});

const brief: Brief = {
  id: 'a2-99',
  number: 99,
  level: 'A2',
  slug: 'test',
  title: 't',
  description: 'd',
  blooketMode: 'Gold Quest',
  source: 's',
  topics: [
    { name: 'A', count: 4, focus: '' },
    { name: 'B', count: 4, focus: '' },
  ],
};
const pool = [
  ...[1, 2, 3, 4, 5].map((i) => candidate(i, 'A')),
  ...[6, 7, 8, 9].map((i) => candidate(i, 'B')),
];

describe('content pipeline (QST-01/02)', () => {
  it('assembles an unreviewed set with an even key and mixed topics', () => {
    const set = assemble(brief, pool, new Set(['q1']));
    expect(set.questions).toHaveLength(8);
    expect(set.questions.every((q) => !q.reviewed && q.answers[q.correct - 1] === 'richtig')).toBe(
      true,
    );
    expect([1, 2, 3, 4].map((p) => set.questions.filter((q) => q.correct === p).length)).toEqual([
      2, 2, 2, 2,
    ]);
    expect(set.questions.map((q) => q.topic).join('')).toBe('ABABABAB');
  });

  it('fails when too few questions are left', () => {
    expect(() => assemble(brief, pool, new Set(['q1', 'q2']))).toThrow('Topic "A"');
  });

  it('rejects broken candidates', () => {
    const bad = { ...candidate(1, 'A'), answers: ['a', 'a', 'b', 'c'], text: 'x'.repeat(81) };
    expect(formProblems(bad, new Set())).toEqual(['text length 81', 'repeated answer']);
  });

  it('isolates German inside Arabic', () => {
    expect(isolateGerman('الفعل ⁨sein⁩: ich bin، -st')).toBe('الفعل ⁨sein⁩: ⁨ich bin⁩، ⁨-st⁩');
  });
});
