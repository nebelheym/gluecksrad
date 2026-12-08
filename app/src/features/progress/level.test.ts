import { describe, expect, it } from 'vitest';
import type { TopicAgg } from '../../data/tpr';
import { estimateLevel, levelOfSet, levelRows } from './level';

const t = (topicId: string, attempts: number, best: number): TopicAgg => ({
  topicId,
  attempts,
  best,
  last: best,
  lastAt: '2026-12-08',
});

describe('TPR-03 level estimate', () => {
  it('reads the level from the set id', () => {
    expect(levelOfSet('a2-03')).toBe('A2');
    expect(levelOfSet('b1-1-l01')).toBe('B1');
    expect(levelOfSet('a1-2')).toBe('A1');
    expect(levelOfSet('dtz-1')).toBeNull();
    expect(levelOfSet('b10')).toBeNull();
  });
  it('averages the best day per set, weighted by answers', () => {
    expect(levelRows([t('a2-01', 30, 80), t('a2-02', 10, 40)])).toEqual([
      { level: 'A2', answers: 40, avg: 70 },
    ]);
  });
  it('is the highest level with enough answers and 70 %', () => {
    expect(estimateLevel([t('a2-01', 30, 80), t('b1-01', 25, 75)])).toBe('B1');
    expect(estimateLevel([t('a2-01', 30, 80), t('b1-01', 25, 50)])).toBe('A2');
  });
  it('says nothing on too little data or too low results', () => {
    expect(estimateLevel([t('a2-01', 5, 100)])).toBeNull();
    expect(estimateLevel([t('a2-01', 50, 60)])).toBeNull();
    expect(estimateLevel([])).toBeNull();
  });
});
