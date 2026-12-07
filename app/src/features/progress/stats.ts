import type { Attempt } from '../../data/types';

export const XP_PER_CORRECT = 10;
export const XP_PER_LEVEL = 100;

/** Local calendar day, `YYYY-MM-DD` (a streak follows the student's own midnight, not UTC). */
export function dayKey(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

const prevDay = (key: string): string => {
  const [y, m, d] = key.split('-').map(Number) as [number, number, number];
  return dayKey(new Date(y, m - 1, d - 1));
};

export interface Stats {
  /** days in a row with at least one answer; today may still be empty without breaking it */
  streak: number;
  xp: number;
  level: number;
  /** XP into the current level, 0..XP_PER_LEVEL-1 */
  levelXp: number;
  todayXp: number;
}

/** Everything is derived from the attempt log, nothing is stored (and nothing leaves the device). */
export function computeStats(attempts: Attempt[], now: Date = new Date()): Stats {
  const days = new Set<string>();
  let xp = 0;
  let todayXp = 0;
  const today = dayKey(now);
  for (const a of attempts) {
    const k = dayKey(new Date(a.createdAt));
    days.add(k);
    if (a.correct) {
      xp += XP_PER_CORRECT;
      if (k === today) todayXp += XP_PER_CORRECT;
    }
  }
  let streak = 0;
  let k = days.has(today) ? today : prevDay(today);
  while (days.has(k)) {
    streak++;
    k = prevDay(k);
  }
  return {
    streak,
    xp,
    level: Math.floor(xp / XP_PER_LEVEL) + 1,
    levelXp: xp % XP_PER_LEVEL,
    todayXp,
  };
}
