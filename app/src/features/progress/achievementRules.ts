/** PRF-02: achievements are computed from the attempt log, never stored. Pure. */
import type { Lesson } from '../../content/lessons/types';
import { EXERCISE_TYPES } from '../../content/lessons/types';
import type { QuestionSet } from '../../content/questions/types';
import type { Attempt } from '../../data/types';
import { latestByRef, progressOf, refKey, topicSteps } from '../lessons/session';
import { dayKey } from './stats';

export type AchievementId =
  | 'first'
  | 'correct-10'
  | 'correct-100'
  | 'correct-500'
  | 'streak-3'
  | 'streak-7'
  | 'streak-30'
  | 'topic'
  | 'lesson'
  | 'types'
  | 'writer'
  | 'fixer';

export interface Achievement {
  id: AchievementId;
  /** current value towards the goal */
  value: number;
  goal: number;
  done: boolean;
}

const TYPED = new Set(['gap_free', 'transform']);

/** Longest run of calendar days (device time) with at least one answer. */
export function bestStreak(attempts: Attempt[]): number {
  const days = [...new Set(attempts.map((a) => dayKey(new Date(a.createdAt))))].sort();
  let best = 0;
  let run = 0;
  let prev: Date | null = null;
  for (const k of days) {
    const [y, m, d] = k.split('-').map(Number) as [number, number, number];
    const cur = new Date(y, m - 1, d);
    const next = prev ? new Date(prev.getFullYear(), prev.getMonth(), prev.getDate() + 1) : null;
    run = next && next.getTime() === cur.getTime() ? run + 1 : 1;
    best = Math.max(best, run);
    prev = cur;
  }
  return best;
}

/** Questions answered wrong once and right later. */
function fixed(attempts: Attempt[]): number {
  const state = new Map<string, 'wrong' | 'fixed'>();
  for (const a of [...attempts].sort((x, y) => x.createdAt.localeCompare(y.createdAt))) {
    const k = refKey(a);
    if (!a.correct) {
      if (state.get(k) !== 'fixed') state.set(k, 'wrong');
    } else if (state.get(k) === 'wrong') state.set(k, 'fixed');
  }
  return [...state.values()].filter((v) => v === 'fixed').length;
}

/** Topics and lessons whose every point has a correct latest answer. */
function mastered(attempts: Attempt[], lessons: Lesson[], sets: QuestionSet[]) {
  const latest = latestByRef(attempts);
  let topics = 0;
  let lessonsDone = 0;
  for (const l of lessons) {
    let all = true;
    for (const t of l.topics) {
      const p = progressOf(topicSteps(l, t, sets), latest);
      if (p.total > 0 && p.correct === p.total) topics++;
      else all = false;
    }
    if (all && l.topics.length) lessonsDone++;
  }
  return { topics, lessons: lessonsDone };
}

const a = (id: AchievementId, value: number, goal: number): Achievement => ({
  id,
  value: Math.min(value, goal),
  goal,
  done: value >= goal,
});

export function computeAchievements(
  attempts: Attempt[],
  lessons: Lesson[],
  sets: QuestionSet[],
): Achievement[] {
  const correct = attempts.filter((x) => x.correct);
  const streak = bestStreak(attempts);
  const m = mastered(attempts, lessons, sets);
  const types = new Set(correct.map((x) => x.exType).filter(Boolean));
  const typed = correct.filter((x) => x.exType && TYPED.has(x.exType)).length;
  return [
    a('first', attempts.length, 1),
    a('correct-10', correct.length, 10),
    a('correct-100', correct.length, 100),
    a('correct-500', correct.length, 500),
    a('streak-3', streak, 3),
    a('streak-7', streak, 7),
    a('streak-30', streak, 30),
    a('topic', m.topics, 1),
    a('lesson', m.lessons, 1),
    a('types', EXERCISE_TYPES.filter((t) => types.has(t)).length, EXERCISE_TYPES.length),
    a('writer', typed, 25),
    a('fixer', fixed(attempts), 10),
  ];
}

/** Ids done now but not in `before` (PRF-03). */
export const newlyDone = (before: Set<AchievementId>, now: Achievement[]) =>
  now.filter((x) => x.done && !before.has(x.id));
