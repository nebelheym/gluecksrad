import type { Rng } from '../../../lib/random';

/** Pure wheel maths, no DOM and no React: easy to test (docs/ARCHITECTURE.md §3). */
export const TAU = 2 * Math.PI;

export const WHEEL_COLORS = [
  '#6366f1',
  '#ec4899',
  '#10b981',
  '#f59e0b',
  '#3b82f6',
  '#8b5cf6',
  '#ef4444',
  '#14b8a6',
  '#f97316',
  '#06b6d4',
  '#84cc16',
  '#d946ef',
] as const;

export function pickColor(i: number, n: number): string {
  let idx = i % WHEEL_COLORS.length;
  // avoid the same colour on the last and the first slice
  if (n > 1 && i === n - 1 && idx === 0) idx = 6;
  return WHEEL_COLORS[idx] as string;
}

/** Index of the slice under the pointer (the pointer is at the top, -90 degrees). */
export function sliceUnderPointer(n: number, rotation: number): number {
  if (n === 0) return -1;
  const slice = TAU / n;
  const norm = (((-Math.PI / 2 - rotation) % TAU) + TAU) % TAU;
  return Math.floor(norm / slice) % n;
}

export interface SpinPlan {
  winnerIndex: number;
  /** total rotation to add to the start rotation */
  total: number;
}

/**
 * The winner is drawn FIRST with a uniform integer, then the wheel is made to stop on it
 * (random offset inside the slice, 4-6 full turns). The animation can therefore never bias the result.
 */
export function planSpin(n: number, rotation: number, int: Rng, float: () => number): SpinPlan {
  const winnerIndex = int(n);
  const slice = TAU / n;
  const offset = (float() - 0.5) * 0.65 * slice;
  const winAngle = winnerIndex * slice + slice / 2 + offset;
  const desired = (((-Math.PI / 2 - winAngle) % TAU) + TAU) % TAU;
  const current = ((rotation % TAU) + TAU) % TAU;
  let delta = desired - current;
  if (delta <= 0) delta += TAU;
  return { winnerIndex, total: (4 + int(3)) * TAU + delta };
}

const RAMP = 0.08;

/** Friction-like profile: short ramp-up, then velocity falls linearly to zero. p and result are 0..1. */
export const spinPosition = (p: number): number =>
  p < RAMP ? (2 * p * p) / (2 * RAMP) : RAMP + (1 - RAMP) * (1 - ((1 - p) / (1 - RAMP)) ** 2);

export const spinVelocity = (p: number): number => (p < RAMP ? p / RAMP : (1 - p) / (1 - RAMP));
