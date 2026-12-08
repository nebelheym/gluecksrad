import { describe, expect, it } from 'vitest';
import { lessons } from '../../content/lessons';
import { questionSets } from '../../content/questions';
import type { Attempt } from '../../data/types';
import { topicSteps } from '../lessons/session';
import { bestStreak, computeAchievements, newlyDone } from './achievementRules';

let n = 0;
const at = (over: Partial<Attempt> = {}): Attempt => ({
  id: `a${++n}`,
  createdAt: '2026-12-07T10:00:00',
  deviceId: 'd',
  setId: 's',
  setVersion: 1,
  questionId: `q${n}`,
  answer: 'x',
  correct: true,
  ...over,
});
const get = (list: ReturnType<typeof computeAchievements>, id: string) =>
  list.find((x) => x.id === id);

describe('PRF-02 achievements from the log', () => {
  it('PRF-02: empty log — nothing done', () => {
    expect(computeAchievements([], lessons, questionSets).every((x) => !x.done)).toBe(true);
  });

  it('PRF-02: best streak stays after a gap', () => {
    const days = ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-05'];
    const log = days.map((d) => at({ createdAt: `${d}T12:00:00` }));
    expect(bestStreak(log)).toBe(3);
    expect(get(computeAchievements(log, lessons, questionSets), 'streak-3')?.done).toBe(true);
    expect(get(computeAchievements(log, lessons, questionSets), 'streak-7')).toMatchObject({
      value: 3,
      done: false,
    });
  });

  it('PRF-02: all six exercise types of B1.1/1 answered right', () => {
    const types = ['choice', 'gap_bank', 'gap_free', 'transform', 'match', 'build'];
    const log = types.map((exType) => at({ exType }));
    expect(get(computeAchievements(log, lessons, questionSets), 'types')?.done).toBe(true);
    expect(get(computeAchievements(log.slice(1), lessons, questionSets), 'types')?.value).toBe(5);
  });

  it('PRF-02: a fixed mistake counts once', () => {
    const log = [
      at({ questionId: 'x', correct: false, createdAt: '2026-12-07T10:00:00' }),
      at({ questionId: 'x', correct: true, createdAt: '2026-12-07T11:00:00' }),
      at({ questionId: 'x', correct: false, createdAt: '2026-12-07T12:00:00' }),
      at({ questionId: 'x', correct: true, createdAt: '2026-12-07T13:00:00' }),
    ];
    expect(get(computeAchievements(log, lessons, questionSets), 'fixer')?.value).toBe(1);
  });

  it('PRF-02: a topic with every point right is mastered', () => {
    const l = lessons.find((x) => x.id === 'b1-1-l01');
    const t = l?.topics[0];
    if (!l || !t) throw new Error('no lesson');
    const log = topicSteps(l, t, questionSets).flatMap((s) =>
      (s.kind === 'match' ? s.pairs.map((p) => p.ref) : [s.ref]).map((r) => at({ ...r })),
    );
    const list = computeAchievements(log, lessons, questionSets);
    expect(get(list, 'topic')?.done).toBe(true);
    expect(get(list, 'lesson')?.done).toBe(false);
  });

  it('PRF-03: newly done = done now, not before', () => {
    const now = computeAchievements([at()], lessons, questionSets);
    expect(newlyDone(new Set(), now).map((x) => x.id)).toEqual(['first']);
    expect(newlyDone(new Set(['first']), now)).toEqual([]);
  });
});
