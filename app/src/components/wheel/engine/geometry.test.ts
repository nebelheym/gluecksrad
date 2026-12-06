import { describe, expect, it } from 'vitest';
import { planSpin, sliceUnderPointer, spinPosition, TAU } from './geometry';

// Deterministic generators for the tests (the real ones use crypto).
function lcg(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

describe('wheel', () => {
  it('stops exactly on the drawn winner', () => {
    const rnd = lcg(7);
    for (let n = 1; n <= 40; n++) {
      for (let k = 0; k < 50; k++) {
        const rot = rnd() * 100;
        const plan = planSpin(n, rot, (m) => Math.floor(rnd() * m), rnd);
        expect(sliceUnderPointer(n, rot + plan.total)).toBe(plan.winnerIndex);
        expect(plan.total).toBeGreaterThanOrEqual(4 * TAU);
      }
    }
  });

  it('winners are uniformly distributed (chi-square, 10 slices)', () => {
    const rnd = lcg(42);
    const n = 10;
    const draws = 20000;
    const counts = new Array<number>(n).fill(0);
    let rot = 0;
    for (let i = 0; i < draws; i++) {
      const plan = planSpin(n, rot, (m) => Math.floor(rnd() * m), rnd);
      rot += plan.total;
      const w = sliceUnderPointer(n, rot);
      counts[w] = (counts[w] ?? 0) + 1;
    }
    const expected = draws / n;
    const chi = counts.reduce((a, c) => a + (c - expected) ** 2 / expected, 0);
    // 9 degrees of freedom: 99.9 % critical value is 27.88
    expect(chi).toBeLessThan(27.88);
  });

  it('spin profile starts at 0, ends at 1 and never goes backwards', () => {
    expect(spinPosition(0)).toBe(0);
    expect(spinPosition(1)).toBeCloseTo(1, 10);
    let prev = 0;
    for (let p = 0; p <= 1; p += 0.01) {
      const x = spinPosition(p);
      expect(x).toBeGreaterThanOrEqual(prev - 1e-12);
      prev = x;
    }
  });
});
