import type { TopicAgg } from '../../data/tpr';

export type Lvl = 'A1' | 'A2' | 'B1';
export const LEVELS: Lvl[] = ['A1', 'A2', 'B1'];

/** Set ids start with their level (`a2-03`, `b1-1-l01`); anything else is not counted. */
export function levelOfSet(setId: string): Lvl | null {
  const m = /^(a1|a2|b1)(?![a-z0-9])/i.exec(setId);
  return m ? (m[1]?.toUpperCase() as Lvl) : null;
}

export interface LevelRow {
  level: Lvl;
  /** answers given in sets of this level */
  answers: number;
  /** average of the best day per set, weighted by answers, 0..100 */
  avg: number;
}

/** TPR-03: per level, how much was practised and how well (from the shared aggregates only). */
export function levelRows(topics: TopicAgg[]): LevelRow[] {
  return LEVELS.flatMap((level) => {
    const own = topics.filter((t) => levelOfSet(t.topicId) === level);
    const answers = own.reduce((s, t) => s + t.attempts, 0);
    if (answers === 0) return [];
    const avg = Math.round(own.reduce((s, t) => s + t.best * t.attempts, 0) / answers);
    return [{ level, answers, avg }];
  });
}

export const MIN_ANSWERS = 20;
export const PASS_PCT = 70;

/**
 * A rough guide, not an exam result: the highest level with at least MIN_ANSWERS answers and an
 * average of PASS_PCT or more; null when there is not enough data.
 */
export function estimateLevel(topics: TopicAgg[]): Lvl | null {
  const rows = levelRows(topics).filter((r) => r.answers >= MIN_ANSWERS && r.avg >= PASS_PCT);
  return rows.length ? (rows[rows.length - 1] as LevelRow).level : null;
}
