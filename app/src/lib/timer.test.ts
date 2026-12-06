import { describe, expect, it } from 'vitest';
import { DEFAULT_TIMERS, formatTime, sanitizeTimer, zoneAt } from './timer';

describe('zones (SPK-05)', () => {
  const t2 = DEFAULT_TIMERS.teil2;
  it('Teil 2: red < 1:30, yellow from 1:30, green from 3:00, over at max', () => {
    expect(zoneAt(0, t2)).toBe('red');
    expect(zoneAt(89, t2)).toBe('red');
    expect(zoneAt(90, t2)).toBe('yellow');
    expect(zoneAt(179, t2)).toBe('yellow');
    expect(zoneAt(180, t2)).toBe('green');
    expect(zoneAt(300, t2)).toBe('over');
  });
  it('Teil 1: 2 minutes per person, warning in the last 30 s', () => {
    const t1 = DEFAULT_TIMERS.teil1;
    expect(zoneAt(60, t1)).toBe('green');
    expect(zoneAt(90, t1)).toBe('yellow');
    expect(zoneAt(120, t1)).toBe('over');
  });
  it('max 0 means no limit', () => expect(zoneAt(9999, { ...t2, max: 0 })).toBe('green'));
});

describe('formatTime', () => {
  it('floors elapsed time and ceils countdowns', () => {
    expect(formatTime(59.9)).toBe('0:59');
    expect(formatTime(59.1, true)).toBe('1:00');
    expect(formatTime(125)).toBe('2:05');
    expect(formatTime(-3)).toBe('0:00');
  });
});

describe('sanitizeTimer', () => {
  it('keeps zone order and puts max after the last stop', () => {
    const c = sanitizeTimer(
      { stops: [{ at: 0 }, { at: 4 }, { at: 2 }], max: 1, prep: 99 },
      DEFAULT_TIMERS.teil2,
    );
    expect(c.stops.map((s) => s.zone)).toEqual(['red', 'yellow', 'green']);
    expect(c.stops[1]?.at).toBe(4);
    expect(c.stops[2]?.at).toBeGreaterThan(4);
    expect(c.max).toBeGreaterThan(c.stops[2]?.at ?? 0);
    expect(c.prep).toBe(10);
  });
  it('falls back to defaults on garbage', () =>
    expect(sanitizeTimer('x', DEFAULT_TIMERS.teil3)).toEqual(DEFAULT_TIMERS.teil3));
});
