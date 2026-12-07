import { describe, expect, it } from 'vitest';
import { lessons } from '../../content/lessons';
import { checkLesson, uncoveredReport } from '../../content/lessons/rules';
import type { Lesson } from '../../content/lessons/types';
import { questionSets } from '../../content/questions';
import type { Attempt } from '../../data/types';
import { levels } from '../../levels';
import { latest, topicsFor } from '../questions/hub';
import {
  coveredQuestions,
  finalSteps,
  latestByRef,
  onlyWrong,
  progressOf,
  stepRefs,
  topicSteps,
} from './session';

const seq = () => {
  let i = 0;
  return (max: number) => i++ % max;
};
const b1l1 = lessons.find((l) => l.id === 'b1-1-l01') as Lesson;
const att = (
  setId: string,
  setVersion: number,
  questionId: string,
  correct: boolean,
  t = '2026-12-07T10:00:00Z',
): Attempt => ({
  id: `${setId}${questionId}${t}`,
  createdAt: t,
  deviceId: 'd',
  setId,
  setVersion,
  questionId,
  answer: 'x',
  correct,
});

describe('LSN-01/05 lesson files', () => {
  it('LSN-05: every lesson passes without errors', () => {
    for (const l of lessons)
      expect(checkLesson(l, questionSets).filter((i) => i.level === 'error')).toEqual([]);
  });

  it('LSN-05: a reference to a missing set or topic is an error', () => {
    const bad: Lesson = structuredClone(b1l1);
    const ex = bad.topics[0]?.exercises[0];
    if (ex?.type === 'choice') ex.from = { set: 'b1-01', topic: 'Gibt es nicht' };
    expect(checkLesson(bad, questionSets).some((i) => i.level === 'error')).toBe(true);
  });

  it('LSN-05: a gap_bank answer missing from the box is an error', () => {
    const bad: Lesson = structuredClone(b1l1);
    const ex = bad.topics.flatMap((t) => t.exercises).find((e) => e.type === 'gap_bank');
    if (ex?.type === 'gap_bank') ex.bank = ex.bank.filter((w) => w !== 'des');
    expect(checkLesson(bad, questionSets).some((i) => i.message.includes('нет в рамке'))).toBe(
      true,
    );
  });

  it('LSN-02: B1.1 lesson 1 uses all six exercise types', () => {
    const types = new Set(b1l1.topics.flatMap((t) => t.exercises.map((e) => e.type)));
    expect([...types].sort()).toEqual([
      'build',
      'choice',
      'gap_bank',
      'gap_free',
      'match',
      'transform',
    ]);
  });
});

describe('LSN-03 topics and progress', () => {
  it('LSN-03: B1.1 lesson 1 has the three grammar topics of the book first', () => {
    expect(b1l1.topics.slice(0, 3).map((t) => t.title)).toEqual([
      'Adjektive im Dativ',
      'Zweiteilige Konjunktionen',
      'wegen + Genitiv',
    ]);
  });

  it('LSN-01.6: referenced QST questions are logged under their own set (old answers count)', () => {
    const topic = b1l1.topics[0];
    if (!topic) throw new Error('no topic');
    const steps = topicSteps(b1l1, topic, questionSets);
    const first = steps[0];
    if (first?.kind !== 'choice') throw new Error('expected choice');
    expect(first.ref.setId).toBe('b1-01');
    const p = progressOf(steps, latestByRef([att('b1-01', 1, first.ref.questionId, true)]));
    expect(p.correct).toBe(1);
    expect(p.total).toBe(steps.flatMap(stepRefs).length);
  });

  it('LSN-03.3: repeat mistakes = steps and match pairs whose latest answer is wrong', () => {
    const topic = b1l1.topics.find((t) => t.id === 'doppel');
    if (!topic) throw new Error('no topic');
    const steps = topicSteps(b1l1, topic, questionSets);
    const match = steps.find((s) => s.kind === 'match');
    if (match?.kind !== 'match') throw new Error('no match');
    const [p1, p2] = match.pairs;
    const log = [
      att(p1?.ref.setId ?? '', 1, p1?.ref.questionId ?? '', false),
      att(p2?.ref.setId ?? '', 1, p2?.ref.questionId ?? '', false),
      att(p2?.ref.setId ?? '', 1, p2?.ref.questionId ?? '', true, '2026-12-07T11:00:00Z'),
    ];
    const wrong = onlyWrong(steps, latestByRef(log));
    expect(wrong).toHaveLength(1);
    expect(wrong[0]?.kind === 'match' && wrong[0].pairs.map((p) => p.pair.id)).toEqual([
      p1?.pair.id,
    ]);
  });
});

describe('LSN-06 lesson test', () => {
  it('LSN-06: about 20 points, every topic present, match as a block of up to 4 pairs', () => {
    const steps = finalSteps(b1l1, questionSets, seq());
    const points = steps.flatMap(stepRefs).length;
    expect(points).toBeGreaterThanOrEqual(20);
    expect(points).toBeLessThanOrEqual(24);
    expect(new Set(steps.map((s) => s.topicId))).toEqual(new Set(b1l1.topics.map((t) => t.id)));
    for (const s of steps) if (s.kind === 'match') expect(s.pairs.length).toBeLessThanOrEqual(4);
  });
});

describe('LSN-07 no question is lost', () => {
  it('LSN-07.3: every QST question is in a lesson, or its set is still listed in Üben', () => {
    const covered = coveredQuestions(lessons, questionSets);
    const shown = new Set(
      levels.flatMap((l) => {
        const { rows, rest } = topicsFor(l.id, latest());
        return [...rows.flatMap((r) => r.sets), ...rest].map((s) => s.id);
      }),
    );
    const lost = latest().flatMap((s) =>
      s.questions
        .filter((q) => !covered.has(`${s.id}#${q.id}`) && !shown.has(s.id))
        .map((q) => `${s.id}#${q.id}`),
    );
    expect(lost).toEqual([]);
    // every lesson shows up under its level topic
    for (const l of lessons)
      expect(topicsFor(l.level, latest()).rows.some((r) => r.lesson?.id === l.id)).toBe(true);
    expect(uncoveredReport(lessons, questionSets).every((i) => i.level === 'warning')).toBe(true);
  });
});
