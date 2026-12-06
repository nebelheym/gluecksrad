import { describe, expect, it } from 'vitest';
import {
  assignSituations,
  candidates,
  drawFromBag,
  formPairs,
  makeGroups,
  pickPhotos,
  remainingPairs,
} from './selection';

function lcg(seed: number) {
  let s = seed;
  return (m: number) => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return Math.floor((s / 4294967296) * m);
  };
}
const ids = (n: number) => Array.from({ length: n }, (_, i) => `s${i}`);

describe('formPairs', () => {
  it('pairs everybody exactly once', () => {
    const r = formPairs(ids(8), lcg(1));
    expect(r.leftover).toBeNull();
    expect(r.pairs).toHaveLength(4);
    expect(r.pairs.flat().sort()).toEqual(ids(8).sort());
  });
  it('odd number: 3 pairs and one left over (7 people)', () => {
    const r = formPairs(ids(7), lcg(2));
    expect(r.pairs).toHaveLength(3);
    expect(r.leftover).not.toBeNull();
    expect([...r.pairs.flat(), r.leftover].sort()).toEqual(ids(7).sort());
  });
  it('empty and single', () => {
    expect(formPairs([], lcg(1))).toEqual({ pairs: [], leftover: null });
    expect(formPairs(['a'], lcg(1))).toEqual({ pairs: [], leftover: 'a' });
  });
});

describe('makeGroups (whole group, SPK-04)', () => {
  const sizes = (n: number, size: number) =>
    makeGroups(ids(n), size, lcg(n * 10 + size))
      .map((g) => g.length)
      .sort();
  it('9 people by 2 -> three pairs and a trio (2,2,2,3)', () =>
    expect(sizes(9, 2)).toEqual([2, 2, 2, 3]));
  it('7 people by 2 -> 2,2,3', () => expect(sizes(7, 2)).toEqual([2, 2, 3]));
  it('7 people by 3 -> 2,2,3, never a group of one', () => expect(sizes(7, 3)).toEqual([2, 2, 3]));
  it('everybody is in exactly one group', () => {
    const g = makeGroups(ids(11), 4, lcg(5)).flat();
    expect(g.sort()).toEqual(ids(11).sort());
  });
  it('one person is a group of one only if alone', () => expect(sizes(1, 2)).toEqual([1]));
});

describe('candidates and rounds (SPK-01)', () => {
  const students = [
    { id: 'a', present: true },
    { id: 'b', present: false },
    { id: 'c', present: true },
  ];
  it('absent students never take part', () =>
    expect(candidates(students, [], true)).toEqual(['a', 'c']));
  it('spoken students are skipped while noRepeat is on', () => {
    expect(candidates(students, ['a'], true)).toEqual(['c']);
    expect(candidates(students, ['a'], false)).toEqual(['a', 'c']);
  });
  it('a pair is done when both have spoken', () => {
    const pairs = [
      ['a', 'b'],
      ['c', 'd'],
    ];
    expect(remainingPairs(pairs, ['a', 'b'])).toEqual([['c', 'd']]);
    expect(remainingPairs(pairs, ['a'])).toHaveLength(2);
  });
});

describe('drawFromBag (no repeats, e.g. Zusatzfrage)', () => {
  it('gives every item once before any repeats', () => {
    const all = ['q1', 'q2', 'q3', 'q4'];
    const int = lcg(9);
    let used: string[] = [];
    const seen: string[] = [];
    for (let i = 0; i < 4; i++) {
      const r = drawFromBag(all, used, int);
      if (!r) throw new Error('empty');
      used = r.used;
      seen.push(r.item);
    }
    expect([...seen].sort()).toEqual(all);
    const next = drawFromBag(all, used, int);
    expect(next?.used).toHaveLength(1); // refilled
  });
  it('empty bag gives null', () => expect(drawFromBag([], [], lcg(1))).toBeNull());
});

describe('pickPhotos (Teil 2, SPK-03)', () => {
  const files = ['a.jpg', 'b.jpg', 'c.jpg', 'd.jpg'];
  it('a pair gets two different photos of the theme', () => {
    for (let seed = 1; seed < 40; seed++) {
      const [x, y] = pickPhotos(files, 2, [], lcg(seed));
      expect(x).toBeDefined();
      expect(y).toBeDefined();
      expect(x).not.toBe(y);
    }
  });
  it('prefers photos that were not shown yet', () => {
    const r = pickPhotos(files, 2, ['a.jpg', 'b.jpg'], lcg(3));
    expect(r.sort()).toEqual(['c.jpg', 'd.jpg']);
  });
  it('still gives photos when almost everything was shown', () => {
    expect(pickPhotos(files, 2, ['a.jpg', 'b.jpg', 'c.jpg'], lcg(4))).toHaveLength(2);
  });
  it('a theme with one photo gives one photo', () =>
    expect(pickPhotos(['only.jpg'], 2, [], lcg(1))).toEqual(['only.jpg']));
});

describe('assignSituations (Teil 3 whole group)', () => {
  const sit = Array.from({ length: 15 }, (_, i) => `t3-${i}`);
  it('every group gets its own situation', () => {
    const a = assignSituations(sit, 4, lcg(11));
    expect(a).toHaveLength(4);
    expect(new Set(a).size).toBe(4);
  });
  it('refills when there are more groups than situations', () => {
    const a = assignSituations(['x', 'y'], 5, lcg(2));
    expect(a).toHaveLength(5);
    expect(new Set(a.slice(0, 2)).size).toBe(2);
  });
});
