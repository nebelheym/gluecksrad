import { describe, expect, it } from 'vitest';
import { byTest } from './groupStats';

const tp = (topicId: string, best: number, attempts = 10) => ({
  topicId,
  attempts,
  best,
  last: best - 5,
  lastAt: '2026-12-08',
});
const m = (nick: string, topics: ReturnType<typeof tp>[]) => ({
  nick,
  joined: '2026-12-01',
  active: '2026-12-08',
  topics,
});

describe('TPR-03.6 results per test', () => {
  const rows = byTest([
    m('Anna', [tp('a2-01', 90), tp('a2-02', 50)]),
    m('Ben', [tp('a2-01', 70)]),
    m('Cem', []),
  ]);
  it('counts who did a test and averages their best results', () => {
    const r = rows.find((x) => x.topicId === 'a2-01');
    expect(r?.done.map((d) => d.nick)).toEqual(['Anna', 'Ben']);
    expect(r?.avgBest).toBe(80);
    expect(r?.answers).toBe(20);
  });
  it('lists the members who did not do it yet', () => {
    expect(rows.find((x) => x.topicId === 'a2-01')?.missing).toEqual(['Cem']);
    expect(rows.find((x) => x.topicId === 'a2-02')?.missing).toEqual(['Ben', 'Cem']);
  });
  it('puts the most done test first; nothing for an empty group', () => {
    expect(rows[0]?.topicId).toBe('a2-01');
    expect(byTest([])).toEqual([]);
    expect(byTest([m('Cem', [])])).toEqual([]);
  });
});
