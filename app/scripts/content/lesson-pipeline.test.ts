import { describe, expect, it } from 'vitest';
import { checkLesson, validateLessonShape } from '../../src/content/lessons/rules.ts';
import type { Lesson } from '../../src/content/lessons/types.ts';
import {
  assembleLesson,
  type ExerciseBrief,
  judge,
  type LessonBrief,
  type LessonCandidate,
  lessonFormProblems,
  type RawItem,
} from './lesson-pipeline.ts';

const explanation = {
  de: 'Erklärung',
  en: 'Explanation',
  ru: 'Объяснение',
  tr: 'Açıklama',
  ar: 'شرح weil',
  es: 'Explicación',
};
const cand = (exercise: string, key: string, item: Omit<RawItem, 'explanation'>) =>
  ({ key, exercise, item: { ...item, explanation }, problems: [] }) as LessonCandidate;
const ex = (type: ExerciseBrief['type'], extra: Partial<ExerciseBrief> = {}): ExerciseBrief => ({
  id: type,
  type,
  count: 1,
  ...extra,
});

describe('lessonFormProblems', () => {
  const check = (e: ExerciseBrief, item: Omit<RawItem, 'explanation'>) =>
    lessonFormProblems(e, { ...item, explanation }, new Set());

  it('counts gaps and keeps box answers in the box', () => {
    const box = ex('gap_bank', { bank: ['um', 'ohne'] });
    expect(check(box, { text: 'Ich gehe, ___ zu fragen.', answers: [['ohne']] })).toEqual([]);
    expect(check(box, { text: 'Ich gehe ___.', answers: [['statt']] })).not.toEqual([]);
    expect(check(box, { text: '___ und ___', answers: [['um']] })).not.toEqual([]);
  });

  it('wants build answers made of the chunks', () => {
    const chunks = ['Ich', 'werde', 'morgen', 'kommen'];
    expect(check(ex('build'), { chunks, answers: ['Morgen werde ich kommen.'] })).toEqual([]);
    expect(check(ex('build'), { chunks, answers: ['Morgen komme ich.'] })).not.toEqual([]);
  });
});

describe('judge', () => {
  it('rejects a gap where the checker finds another word', () => {
    const c = cand('gap_free', 'x1', { text: 'Wir ___ morgen kommen.', answers: [['werden']] });
    judge(ex('gap_free'), c, { key: 'x1', gaps: [['werden', 'können']], problem: '' });
    expect(c.problems).toHaveLength(1);
    judge(ex('gap_free'), c, { key: 'x1', gaps: [['Werden']], problem: '' });
    expect(c.problems).toEqual([]);
  });

  it('adds further word orders to transform answers', () => {
    const c = cand('transform', 'x1', {
      text: 'Es regnet. Wir bleiben hier.',
      answers: ['Da es regnet, bleiben wir hier.'],
    });
    judge(ex('transform'), c, {
      key: 'x1',
      sentences: ['Da es regnet, bleiben wir hier.', 'Wir bleiben hier, da es regnet.'],
      problem: '',
    });
    expect(c.problems).toEqual([]);
    expect(c.item.answers).toContain('Wir bleiben hier, da es regnet.');
  });

  it('rejects a sentence task the checker solves differently', () => {
    const c = cand('build', 'x1', { chunks: ['Er', 'wird', 'kommen'] });
    judge(ex('build'), c, { key: 'x1', sentences: ['er wird kommen.'], problem: '' });
    expect(c.problems).toEqual([]);
    judge(ex('build'), c, { key: 'x1', sentences: ['Wird er kommen?'], problem: '' });
    expect(c.problems).toHaveLength(1);
  });

  it('rejects an ambiguous pair', () => {
    const c = cand('match', 'x1', { prompt: 'a', answer: 'B' });
    judge(ex('match'), c, { key: 'x1', acceptable: [1, 2], problem: '' }, ['A', 'B']);
    expect(c.problems).toHaveLength(1);
    judge(ex('match'), c, { key: 'x1', acceptable: [2], problem: '' }, ['A', 'B']);
    expect(c.problems).toEqual([]);
  });
});

describe('assembleLesson', () => {
  const brief: LessonBrief = {
    id: 'b1-1-l03',
    level: 'b1-1',
    lesson: 3,
    title: 'Test',
    source: 'Test',
    topics: [
      {
        id: 't1',
        title: 'Thema',
        kind: 'grammar',
        exercises: [
          ex('choice', { id: 'c', count: 1 }),
          ex('match', { id: 'm', count: 3 }),
          ex('gap_free', { id: 'g', count: 1 }),
        ],
      },
    ],
  };
  const candidates = [
    cand('c', 'x1', { text: 'Ich ___.', options: ['a', 'b', 'c'], correct: 2 }),
    cand('m', 'x2', { prompt: 'eins', answer: 'A' }),
    cand('m', 'x3', { prompt: 'zwei', answer: 'B' }),
    cand('m', 'x4', { prompt: 'drei', answer: 'C' }),
    cand('g', 'x5', { text: 'Wir ___.', hint: '(gehen)', answers: [['gehen']] }),
  ];

  it('writes a lesson that passes the content rules', () => {
    const lesson = assembleLesson(brief, candidates, new Set());
    expect(validateLessonShape(lesson)).toEqual([]);
    expect(checkLesson(lesson, []).filter((i) => i.level === 'error')).toEqual([]);
    const choice = lesson.topics[0]?.exercises[0];
    expect(choice?.type === 'choice' && choice.items?.[0]).toMatchObject({
      options: ['b', 'a', 'c'],
      correct: 1,
      reviewed: false,
    });
  });

  it('appends to an existing lesson and never reuses an exercise id', () => {
    const first = assembleLesson(brief, candidates, new Set());
    expect(() => assembleLesson(brief, candidates, new Set(), first)).toThrow(/already exists/);
    const more: LessonBrief = {
      ...brief,
      topics: [
        {
          ...(brief.topics[0] as LessonBrief['topics'][number]),
          exercises: [ex('gap_free', { id: 'g2' })],
        },
      ],
    };
    const extra = cand('g2', 'x9', { text: 'Du ___.', answers: [['gehst']] });
    const out = assembleLesson(more, [extra], new Set(), first as Lesson);
    expect(out.topics[0]?.exercises.map((e) => e.id)).toEqual(['c', 'm', 'g', 'g2']);
  });

  it('fails when too many items are rejected', () => {
    expect(() => assembleLesson(brief, candidates, new Set(['x1']))).toThrow(/accepted/);
  });
});
