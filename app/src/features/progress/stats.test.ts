import { describe, expect, it } from 'vitest';
import type { Attempt } from '../../data/types';
import { starsOf } from '../lessons/session';
import { computeStats, DAILY_GOAL, rankForLevel } from './stats';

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
    expect(computeStats([], now)).toEqual({
      streak: 0,
      xp: 0,
      level: 1,
      levelXp: 0,
      todayXp: 0,
      todayCorrect: 0,
      rank: 0,
    });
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

describe('gamification', () => {
  it('fox rank grows with the level', () => {
    expect([1, 2, 3, 5, 6, 9, 10, 40].map(rankForLevel)).toEqual([0, 0, 1, 1, 2, 2, 3, 3]);
  });
  it('daily goal counts only today’s correct answers', () => {
    const now = new Date(2026, 11, 8, 12);
    const mk = (d: Date, correct: boolean) =>
      ({ id: `${d.getTime()}${correct}`, createdAt: d.toISOString(), correct }) as never;
    const log = [mk(now, true), mk(now, true), mk(now, false), mk(new Date(2026, 11, 7, 12), true)];
    const s = computeStats(log, now);
    expect(s.todayCorrect).toBe(2);
    expect(DAILY_GOAL).toBe(10);
  });
  it('stars: 0 untouched, 1 from 30 %, 2 from 60 %, 3 from 90 %', () => {
    const p = (correct: number) => ({ total: 10, answered: 10, correct });
    expect([0, 2, 3, 6, 9, 10].map((c) => starsOf(p(c)))).toEqual([0, 0, 1, 2, 3, 3]);
  });
});
