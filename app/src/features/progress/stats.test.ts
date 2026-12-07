import { describe, expect, it } from 'vitest';
import type { Attempt } from '../../data/types';
import { computeStats } from './stats';

const at = (iso: string, correct = true): Attempt => ({
  id: iso + correct,
  createdAt: iso,
  deviceId: 'd',
  setId: 's',
  setVersion: 1,
  questionId: 'q',
  answer: '1',
  correct,
});
const now = new Date(2026, 11, 7, 12, 0); // 7 Dec 2026, local noon
const day = (d: number, h = 10, correct = true) =>
  at(new Date(2026, 11, d, h).toISOString(), correct);

describe('progress stats (game look)', () => {
  it('no attempts: zeros', () => {
    expect(computeStats([], now)).toEqual({ streak: 0, xp: 0, level: 1, levelXp: 0, todayXp: 0 });
  });
  it('10 XP per correct answer, none for a wrong one', () => {
    const s = computeStats([day(7), day(7, 11), day(7, 12, false)], now);
    expect(s.xp).toBe(20);
    expect(s.todayXp).toBe(20);
  });
  it('counts consecutive days ending today', () => {
    expect(computeStats([day(5), day(6), day(7)], now).streak).toBe(3);
  });
  it('an empty today does not break yesterday’s streak', () => {
    expect(computeStats([day(5), day(6)], now).streak).toBe(2);
  });
  it('a missed day resets the streak', () => {
    expect(computeStats([day(4), day(5), day(7)], now).streak).toBe(1);
    expect(computeStats([day(3), day(4)], now).streak).toBe(0);
  });
  it('wrong answers still keep the streak alive', () => {
    expect(computeStats([day(6, 10, false), day(7, 10, false)], now).streak).toBe(2);
  });
  it('level rises every 100 XP', () => {
    const many = Array.from({ length: 12 }, (_, i) => day(7, i % 12));
    const s = computeStats(many, now);
    expect(s.xp).toBe(120);
    expect(s.level).toBe(2);
    expect(s.levelXp).toBe(20);
  });
  it('works across a month boundary', () => {
    const n = new Date(2026, 11, 1, 12);
    const nov30 = at(new Date(2026, 10, 30, 10).toISOString());
    expect(computeStats([nov30, at(new Date(2026, 11, 1, 9).toISOString())], n).streak).toBe(2);
  });
});
