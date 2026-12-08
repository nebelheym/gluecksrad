import { describe, expect, it } from 'vitest';
import { levels } from './index.ts';

describe('level configs', () => {
  it('has the six course levels and dtz', () => {
    expect(levels.map((l) => l.id)).toEqual([
      'a1-1',
      'a1-2',
      'a2-1',
      'a2-2',
      'b1-1',
      'b1-2',
      'dtz',
    ]);
  });
  it('has unique topic ids per level and no set in two topics', () => {
    const seen = new Set<string>();
    for (const l of levels) {
      const ids = l.topics.map((x) => x.id);
      expect(new Set(ids).size, l.id).toBe(ids.length);
      expect(l.topics.length, l.id).toBeGreaterThan(0);
      for (const s of l.topics.flatMap((x) => x.sets)) {
        expect(seen.has(s), s).toBe(false);
        seen.add(s);
      }
    }
  });
});
