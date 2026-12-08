import type { TeacherView, TopicAgg } from '../../data/tpr';

type Member = TeacherView['members'][number];

export interface TestRow {
  topicId: string;
  /** members who did this test, best result first */
  done: { nick: string; best: number; last: number; attempts: number; lastAt: string }[];
  /** members of the group who did not */
  missing: string[];
  /** average of the members' best results, 0..100 */
  avgBest: number;
  answers: number;
}

/** TPR-03.6: the same aggregates, turned around: per test, who did it and how. */
export function byTest(members: Member[]): TestRow[] {
  const ids = new Set<string>();
  for (const m of members) for (const t of m.topics) ids.add(t.topicId);
  return [...ids]
    .map((topicId): TestRow => {
      const done: TestRow['done'] = [];
      const missing: string[] = [];
      for (const m of members) {
        const t: TopicAgg | undefined = m.topics.find((x) => x.topicId === topicId);
        if (t)
          done.push({
            nick: m.nick,
            best: t.best,
            last: t.last,
            attempts: t.attempts,
            lastAt: t.lastAt,
          });
        else missing.push(m.nick);
      }
      done.sort((a, b) => b.best - a.best || a.nick.localeCompare(b.nick));
      return {
        topicId,
        done,
        missing,
        avgBest: Math.round(done.reduce((s, d) => s + d.best, 0) / done.length),
        answers: done.reduce((s, d) => s + d.attempts, 0),
      };
    })
    .sort((a, b) => b.done.length - a.done.length || a.topicId.localeCompare(b.topicId));
}
