import { describe, expect, it } from 'vitest';
import { checkHoeren, hoerenSets } from './index.ts';
import type { HoerenSet } from './types.ts';

describe('Hören content (LH-04)', () => {
  it('ships two valid sets', () => {
    expect(hoerenSets.length).toBeGreaterThanOrEqual(2);
    for (const s of hoerenSets) {
      expect(checkHoeren(s).filter((i) => i.level === 'error')).toEqual([]);
    }
  });

  it('flags audio without a transcript', () => {
    const errs = checkHoeren(hoerenSets[0] as HoerenSet, ['hoeren-99-orphan']).filter(
      (i) => i.level === 'error',
    );
    expect(errs.length).toBe(1);
  });

  it('has 20 items and 14 tracks per set', () => {
    for (const s of hoerenSets) {
      expect(s.teile.flatMap((t) => t.items)).toHaveLength(20);
      expect(s.teile.flatMap((t) => t.tracks)).toHaveLength(14);
    }
  });
});
