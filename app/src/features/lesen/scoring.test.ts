import { describe, expect, it } from 'vitest';
import { lesenSets } from '../../content/lesen';
import { asSetLike, isCorrect, numberedItems, remainingMs, scoreSet, timeUp } from './scoring';

const set = lesenSets[0];
if (!set) throw new Error('no Lesen set');
const perfect = Object.fromEntries(set.teile.flatMap((t) => t.items.map((i) => [i.id, i.correct])));

describe('Lesen scoring (LH-01, LH-02)', () => {
  it('numbers the items 1-25 across the set and gives the set-like shape for the log', () => {
    const n = numberedItems(set);
    expect(n).toHaveLength(25);
    expect(n.map((x) => x.number)).toEqual(Array.from({ length: 25 }, (_, i) => i + 1));
    expect(n.filter((x) => x.teil.teil === 5).map((x) => x.number)).toEqual([
      20, 21, 22, 23, 24, 25,
    ]);
    expect(asSetLike(set).questions).toHaveLength(25);
  });
  it('full marks, per part and in total', () => {
    const s = scoreSet(set, perfect);
    expect(s.parts.map((p) => p.total)).toEqual([5, 5, 6, 3, 6]);
    expect(s.correct).toBe(25);
    expect(s.total).toBe(25);
  });
  it('wrong, missing and empty answers give no point', () => {
    const first = set.teile[0]?.items[0];
    if (!first) throw new Error();
    const wrong = first.correct === 'a' ? 'b' : 'a';
    const s = scoreSet(set, {
      ...perfect,
      [first.id]: wrong,
      [set.teile[3]?.items[0]?.id ?? '']: '',
    });
    expect(s.parts[0]).toMatchObject({ correct: 4, answered: 5 });
    expect(s.parts[3]).toMatchObject({ correct: 2, answered: 2 });
    expect(s.correct).toBe(23);
  });
  it('only the taken parts count', () => {
    const s = scoreSet(set, perfect, [3]);
    expect(s).toMatchObject({ correct: 6, total: 6 });
    expect(s.parts).toHaveLength(1);
  });
  it('Zuordnung: X is a real answer, and a letter does not match X', () => {
    const z = set.teile[1]?.items.find((i) => i.correct === 'X');
    if (!z) throw new Error('set has no X item');
    expect(isCorrect(z, 'X')).toBe(true);
    expect(isCorrect(z, 'a')).toBe(false);
    const other = set.teile[1]?.items.find((i) => i.correct !== 'X');
    expect(isCorrect(other as NonNullable<typeof other>, 'X')).toBe(false);
  });
  it('exam clock: 45 minutes, stops at 0', () => {
    expect(remainingMs(1000, 1000, 45)).toBe(45 * 60_000);
    expect(remainingMs(1000, 1000 + 44 * 60_000, 45)).toBe(60_000);
    expect(timeUp(1000, 1000 + 45 * 60_000 - 1, 45)).toBe(false);
    expect(timeUp(1000, 1000 + 45 * 60_000, 45)).toBe(true);
    expect(remainingMs(1000, 1000 + 99 * 60_000, 45)).toBe(0);
  });
});
